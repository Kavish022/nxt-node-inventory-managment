# Customer approval workflow: database foundation

This is the first implementation step: Prisma models, relations, and an additive
MySQL migration. It does not introduce HTTP endpoints, stage automation, client
login screens, or changes to the existing inventory workflows.

## Business story

A furniture company has an Ahmedabad branch and its warehouses. A client requests
100 custom desks. The company submits a plan and timeline, the designated client
contact requests changes, and the company submits a revised plan. Approval lets
the company proceed to the next stage. Every submitted version and decision is
retained.

A **Product** identifies the catalog item. A **DevelopmentProject** tracks the
work to develop that product or a revision for a customer. The product link can
remain empty until a catalog entry exists. Several projects can reference the
same product. Producing quantities and changing warehouse balances remain
separate workflows; completing a development project does not add stock.

## Relationships

```mermaid
erDiagram
    Company ||--o{ CompanyMember : employs
    User ||--o{ CompanyMember : joins
    Company ||--o{ Branch : operates
    Branch o|--o{ Warehouse : contains
    Company o|--o{ Product : owns
    Company o|--o{ Customer : serves
    Customer ||--o{ CustomerContact : authorizes
    User ||--o{ CustomerContact : represents
    Company ||--o{ DevelopmentProject : owns
    Branch o|--o{ DevelopmentProject : handles
    Customer ||--o{ DevelopmentProject : requests
    Product o|--o{ DevelopmentProject : develops
    DevelopmentProject ||--o{ ProjectRequirementRevision : versions
    DevelopmentProject ||--o{ ProjectStage : orders
    ProjectStage ||--o{ StageSubmission : submits
    ProjectRequirementRevision ||--o{ StageSubmission : specifies
    CustomerContact ||--o{ StageSubmission : reviews
    StageSubmission ||--o| StageReview : receives
```

| Model | Responsibility |
| --- | --- |
| `Company` | Workspace identity for the manufacturer. |
| `CompanyMember` | Internal user membership and a workspace role. This does not replace or automatically grant existing global permissions. |
| `Branch` | A company location; its code is unique within the company. |
| `CustomerContact` | Connects a customer business to a login user; records whether that contact is active and allowed to approve. |
| `DevelopmentProject` | Customer, optional branch/product, owner, dates, and overall progress. Project numbers are unique per company. |
| `ProjectRequirementRevision` | Submitted requirement snapshot, quantity, specifications, delivery request, attachments, and submitter. |
| `ProjectStage` | Named, ordered step with an owner, dates, and whether customer approval is required. |
| `StageSubmission` | A specific review round, exact requirement revision, proposed dates/amount, deliverables, and one designated customer contact. |
| `StageReview` | One final approve/request-changes/reject decision and feedback for that submission. |

Existing `Product` and `Customer` rows gain an optional `companyId`. Existing
`Warehouse` rows gain an optional `branchId`; their company is reached through
the branch. Existing `User` records gain relation fields, not a new global role.
No company is inferred from a user's email address.

## Example stages and state changes

Stages are data owned by each project, rather than new `ProductStatus` enum
values. A future project-creation service can initialize:

1. Requirements and feasibility
2. Proposal and timeline approval
3. Design and sample approval
4. Final development handover

These stages are an example, not automatically seeded records. Manufacturing,
quality inspections, stock receipts, and dispatch can be connected later.

The intended service flow for an approval stage is:

```text
NOT_STARTED -> IN_PROGRESS -> AWAITING_APPROVAL
                                  |
                    +-------------+--------------+
                    |                            |
                 APPROVED                 CHANGES_REQUESTED
                    |                            |
             Stage COMPLETED               Revise the work
                    |                            |
           Next stage can start       Create submission revision 2
```

`APPROVED` is a review decision/submission result; `COMPLETED` is the stage state.
A `REJECTED` review does not authorize the next stage. The company must cancel
the work or explicitly reopen it and submit a replacement proposal. Stages
without customer approval can be completed by an authorized employee without a
customer submission. A project starts as `DRAFT`; the future service activates it
after its requirements and stage plan are ready.

For example, requirement revision 1 may receive proposal submission 1, followed
by a `CHANGES_REQUESTED` review. If the requirement changes, create requirement
revision 2 and proposal submission 2 referencing it. If only the proposal changes,
submission 2 can still reference requirement revision 1. The second submission
gets its own review. The first decision is never overwritten.

This first design deliberately supports one designated approver per submission.
Multiple mandatory approvers, voting, and approval delegation are future scope.

## What the database enforces

- A project's customer, optional product, and optional branch belong to its
  company. Composite foreign keys include `companyId` for this purpose.
- A submission's stage and requirement revision belong to the same project.
- The designated reviewer contact belongs to that project's customer.
- A review refers to the exact contact designated on the submission.
- Only one final review exists per submission.
- Requirement revision numbers are unique within a project; submission revision
  numbers are unique within a stage; stage positions are unique within a project.
- Referenced workflow records use restrictive deletion so parent deletion cannot
  cascade through requirement and approval history.
- Composite workflow references also restrict parent-key updates, preventing
  silent reassignment of linked customers/products/branches to another company
  or an already reviewed submission to a different approver.

The repeated `projectId`/`customerId` fields on submissions allow the database to
check ownership, rather than trusting unrelated IDs supplied by a request.

## Rules for the next service/API step

Prisma relations do not implement a workflow engine or authorization. Before
exposing these models, implement and test these rules in database transactions:

1. Scope internal access to an active `CompanyMember` and the required operation
   permission. Scope external access to the authenticated user's active
   `CustomerContact` and that customer's projects. A global `VIEWER` role is not
   a customer portal permission. Existing APIs are still globally scoped.
2. Validate the company, customer, branch, product, and users are active/not
   archived. Verify assigned internal owners are members of the company.
3. A customer requirement is submitted by that customer's contact, or by an
   authorized employee explicitly acting on their behalf. Record the real actor.
4. Validate positive revision numbers and stage positions, meaningful text,
   positive requested quantities, nonnegative amounts, valid currency codes,
   ordered date ranges, and the structure of JSON fields.
5. Treat submitted requirements, submission content/reviewer assignments, and
   reviews as immutable through the application. The schema itself does not
   prevent SQL updates. Corrections create a new revision. Reviewed contacts
   must not be reassigned to another user/customer.
6. Only the designated contact's authenticated user may review; the contact must
   still be active with `canApprove=true`. Changes/rejection require feedback.
   Check membership at decision time, not just when assigning the reviewer.
7. Permit one pending submission per stage. Supersede an unreviewed pending
   version explicitly before issuing a replacement. Reject decisions on
   superseded submissions and submissions based on stale requirements.
8. Write the review, submission result, stage state, and audit record together.
   Start a stage only after all prior required stages are complete. Do not
   change a running stage plan silently. Block work on held/cancelled projects.
9. Use row locks or compare-and-increment the `version` fields when transitioning
   projects/stages. A version field does not increment or prevent races by itself.
   Allocate revision numbers under the same transaction; handle unique conflicts.
10. A new requirement revision invalidates pending approvals based on old
    requirements. If approved downstream work is affected, explicitly reopen
    those stages and obtain new approvals; retain the old decisions as history.
11. Completing development links/creates the appropriate product only through an
    explicit release operation. Do not automatically activate it or add stock.
    Extend existing product/customer archival guards for active projects.

Payment collection, paid/unpaid state, legal agreement signing, file storage,
and manufacturing orders are not implemented here. `proposedAmount` is an offer,
not proof of payment. Agreement files can be represented as submission attachment
metadata, but do not constitute a signature system. Attachments store metadata
such as `{ storageKey, fileName, mimeType, sizeBytes }`, not file contents or
temporary signed URLs; future endpoints must validate ownership and downloads.

## Migration and existing records

Migration: `202612070001_customer_approval_workflow`.

It adds nine tables and nullable ownership columns to three existing tables.
It does not delete records, create demo users, backfill a company, or apply itself
to the configured database. Existing SKU, barcode, warehouse-code, and customer
email uniqueness rules remain global; full company-scoped catalog uniqueness
and tenant isolation are a later migration/API task.

Before enabling this feature:

1. Apply the migration to a development database whose existing migration history
   is already correct. Follow the root README's baseline procedure for an older
   populated database; never reset it to make migrations pass.
2. Create a company, internal memberships, and branches.
3. Assign the intended customers/products to that company and warehouses to its
   branches. Legacy rows with `companyId=null` cannot participate in a project
   until assigned. Do not move assigned records across companies once in use.
4. Link an existing login user to a customer with `CustomerContact`, explicitly
   granting approval rights where appropriate.
5. Create a project, its first requirement revision, and ordered stages.

Commands from `backend-node`:

```powershell
npx prisma validate
npm run db:generate
# Apply only to the intended, correctly baselined development database:
npm run db:deploy
```

Client generation updates Prisma's TypeScript API. It does not create tables.
Migration deployment creates the tables. Do not use `db push` as a replacement
for the checked-in migration.

On Windows, a running Node process can lock `query_engine-windows.dll.node` and
make in-place generation fail with `EPERM`. Stop the backend/other Prisma users,
run `npm run db:generate`, then restart after the migration has been applied.
The schema was successfully generated into a separate verification directory;
the default installed-client regeneration encountered this file lock.

Verification for this change: Prisma schema validation, fresh client generation,
type-checking the query below, backend TypeScript, and 99 existing backend tests
passed (one optional database test skipped). The SQL migration has been generated
and reviewed but has not been applied/tested against a live MySQL/TiDB database.

## Reading a project's connected records

Once the migration and access checks are in place, the service can query:

```ts
const project = await prisma.developmentProject.findFirst({
  where: { id: projectId, companyId: authorizedCompanyId },
  include: {
    company: true,
    branch: true,
    customer: true,
    product: true,
    requirements: { orderBy: { revision: "desc" } },
    stages: {
      orderBy: { position: "asc" },
      include: {
        submissions: {
          orderBy: { revision: "desc" },
          include: {
            requirementRevision: true,
            reviewerContact: { select: { userId: true } },
            review: true,
          },
        },
      },
    },
  },
});
```

`authorizedCompanyId` must come from a verified membership, not merely from an
untrusted request parameter. A customer-facing query also needs the authenticated
contact's `customerId` filter and a response projection that excludes internal
information. The internal query above is not a ready-made portal endpoint.
