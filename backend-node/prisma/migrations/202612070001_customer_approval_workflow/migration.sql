-- AlterTable
ALTER TABLE `products` ADD COLUMN `companyId` INTEGER NULL;

-- AlterTable
ALTER TABLE `warehouses` ADD COLUMN `branchId` INTEGER NULL;

-- AlterTable
ALTER TABLE `customers` ADD COLUMN `companyId` INTEGER NULL;

-- CreateTable
CREATE TABLE `companies` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(180) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `companies_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `company_members` (
    `companyId` INTEGER NOT NULL,
    `userId` INTEGER NOT NULL,
    `role` ENUM('OWNER', 'ADMIN', 'MEMBER') NOT NULL DEFAULT 'MEMBER',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `company_members_userId_isActive_idx`(`userId`, `isActive`),
    PRIMARY KEY (`companyId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `branches` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `code` VARCHAR(32) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `address` VARCHAR(255) NULL,
    `city` VARCHAR(100) NULL,
    `state` VARCHAR(100) NULL,
    `country` VARCHAR(100) NOT NULL DEFAULT 'India',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `branches_companyId_code_key`(`companyId`, `code`),
    UNIQUE INDEX `branches_id_companyId_key`(`id`, `companyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_contacts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `customerId` INTEGER NOT NULL,
    `userId` INTEGER NOT NULL,
    `canApprove` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `customer_contacts_userId_isActive_idx`(`userId`, `isActive`),
    UNIQUE INDEX `customer_contacts_customerId_userId_key`(`customerId`, `userId`),
    UNIQUE INDEX `customer_contacts_id_customerId_key`(`id`, `customerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `development_projects` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `companyId` INTEGER NOT NULL,
    `branchId` INTEGER NULL,
    `customerId` INTEGER NOT NULL,
    `productId` INTEGER NULL,
    `projectNumber` VARCHAR(40) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `status` ENUM('DRAFT', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `createdById` INTEGER NOT NULL,
    `ownerId` INTEGER NULL,
    `plannedStartAt` DATETIME(3) NULL,
    `plannedEndAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `development_projects_companyId_status_createdAt_idx`(`companyId`, `status`, `createdAt`),
    INDEX `development_projects_branchId_companyId_idx`(`branchId`, `companyId`),
    INDEX `development_projects_customerId_companyId_idx`(`customerId`, `companyId`),
    INDEX `development_projects_productId_companyId_idx`(`productId`, `companyId`),
    INDEX `development_projects_ownerId_status_idx`(`ownerId`, `status`),
    INDEX `development_projects_createdById_idx`(`createdById`),
    UNIQUE INDEX `development_projects_companyId_projectNumber_key`(`companyId`, `projectNumber`),
    UNIQUE INDEX `development_projects_id_customerId_key`(`id`, `customerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_requirement_revisions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `projectId` INTEGER NOT NULL,
    `revision` INTEGER NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `requirements` TEXT NOT NULL,
    `requestedQuantity` DECIMAL(14, 4) NULL,
    `unitOfMeasure` VARCHAR(32) NULL,
    `requestedDeliveryAt` DATETIME(3) NULL,
    `specifications` JSON NULL,
    `attachments` JSON NULL,
    `changeSummary` VARCHAR(1000) NULL,
    `submittedById` INTEGER NOT NULL,
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `project_requirement_revisions_submittedById_idx`(`submittedById`),
    UNIQUE INDEX `project_requirement_revisions_projectId_revision_key`(`projectId`, `revision`),
    UNIQUE INDEX `project_requirement_revisions_id_projectId_key`(`id`, `projectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_stages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `projectId` INTEGER NOT NULL,
    `position` INTEGER NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `status` ENUM('NOT_STARTED', 'IN_PROGRESS', 'AWAITING_APPROVAL', 'CHANGES_REQUESTED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'NOT_STARTED',
    `requiresCustomerApproval` BOOLEAN NOT NULL DEFAULT true,
    `ownerId` INTEGER NULL,
    `plannedStartAt` DATETIME(3) NULL,
    `plannedEndAt` DATETIME(3) NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `project_stages_projectId_status_idx`(`projectId`, `status`),
    INDEX `project_stages_ownerId_status_idx`(`ownerId`, `status`),
    UNIQUE INDEX `project_stages_projectId_position_key`(`projectId`, `position`),
    UNIQUE INDEX `project_stages_id_projectId_key`(`id`, `projectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stage_submissions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `projectId` INTEGER NOT NULL,
    `customerId` INTEGER NOT NULL,
    `stageId` INTEGER NOT NULL,
    `requirementRevisionId` INTEGER NOT NULL,
    `revision` INTEGER NOT NULL,
    `reviewerContactId` INTEGER NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `summary` TEXT NOT NULL,
    `proposedStartAt` DATETIME(3) NULL,
    `proposedEndAt` DATETIME(3) NULL,
    `proposedAmount` DECIMAL(12, 2) NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'INR',
    `deliverables` JSON NULL,
    `attachments` JSON NULL,
    `status` ENUM('PENDING_REVIEW', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED', 'SUPERSEDED') NOT NULL DEFAULT 'PENDING_REVIEW',
    `submittedById` INTEGER NOT NULL,
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `stage_submissions_projectId_customerId_idx`(`projectId`, `customerId`),
    INDEX `stage_submissions_requirementRevisionId_projectId_idx`(`requirementRevisionId`, `projectId`),
    INDEX `stage_submissions_reviewerContactId_customerId_idx`(`reviewerContactId`, `customerId`),
    INDEX `stage_submissions_stageId_projectId_idx`(`stageId`, `projectId`),
    INDEX `stage_submissions_projectId_status_idx`(`projectId`, `status`),
    INDEX `stage_submissions_submittedById_idx`(`submittedById`),
    UNIQUE INDEX `stage_submissions_stageId_revision_key`(`stageId`, `revision`),
    UNIQUE INDEX `stage_submissions_id_reviewerContactId_key`(`id`, `reviewerContactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stage_reviews` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `submissionId` INTEGER NOT NULL,
    `reviewerContactId` INTEGER NOT NULL,
    `decision` ENUM('APPROVED', 'CHANGES_REQUESTED', 'REJECTED') NOT NULL,
    `feedback` TEXT NULL,
    `reviewedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `stage_reviews_submissionId_key`(`submissionId`),
    UNIQUE INDEX `stage_reviews_submissionId_reviewerContactId_key`(`submissionId`, `reviewerContactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `products_companyId_status_idx` ON `products`(`companyId`, `status`);

-- CreateIndex
CREATE UNIQUE INDEX `products_id_companyId_key` ON `products`(`id`, `companyId`);

-- CreateIndex
CREATE INDEX `warehouses_branchId_status_idx` ON `warehouses`(`branchId`, `status`);

-- CreateIndex
CREATE INDEX `customers_companyId_status_idx` ON `customers`(`companyId`, `status`);

-- CreateIndex
CREATE UNIQUE INDEX `customers_id_companyId_key` ON `customers`(`id`, `companyId`);

-- AddForeignKey
ALTER TABLE `products` ADD CONSTRAINT `products_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `company_members` ADD CONSTRAINT `company_members_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `company_members` ADD CONSTRAINT `company_members_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `branches` ADD CONSTRAINT `branches_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `customer_contacts` ADD CONSTRAINT `customer_contacts_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `customer_contacts` ADD CONSTRAINT `customer_contacts_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `development_projects` ADD CONSTRAINT `development_projects_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `development_projects` ADD CONSTRAINT `development_projects_branchId_companyId_fkey` FOREIGN KEY (`branchId`, `companyId`) REFERENCES `branches`(`id`, `companyId`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `development_projects` ADD CONSTRAINT `development_projects_customerId_companyId_fkey` FOREIGN KEY (`customerId`, `companyId`) REFERENCES `customers`(`id`, `companyId`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `development_projects` ADD CONSTRAINT `development_projects_productId_companyId_fkey` FOREIGN KEY (`productId`, `companyId`) REFERENCES `products`(`id`, `companyId`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `development_projects` ADD CONSTRAINT `development_projects_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `development_projects` ADD CONSTRAINT `development_projects_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `project_requirement_revisions` ADD CONSTRAINT `project_requirement_revisions_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `development_projects`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `project_requirement_revisions` ADD CONSTRAINT `project_requirement_revisions_submittedById_fkey` FOREIGN KEY (`submittedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `project_stages` ADD CONSTRAINT `project_stages_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `development_projects`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `project_stages` ADD CONSTRAINT `project_stages_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `stage_submissions` ADD CONSTRAINT `stage_submissions_projectId_customerId_fkey` FOREIGN KEY (`projectId`, `customerId`) REFERENCES `development_projects`(`id`, `customerId`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `stage_submissions` ADD CONSTRAINT `stage_submissions_stageId_projectId_fkey` FOREIGN KEY (`stageId`, `projectId`) REFERENCES `project_stages`(`id`, `projectId`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `stage_submissions` ADD CONSTRAINT `stage_submissions_requirementRevisionId_projectId_fkey` FOREIGN KEY (`requirementRevisionId`, `projectId`) REFERENCES `project_requirement_revisions`(`id`, `projectId`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `stage_submissions` ADD CONSTRAINT `stage_submissions_reviewerContactId_customerId_fkey` FOREIGN KEY (`reviewerContactId`, `customerId`) REFERENCES `customer_contacts`(`id`, `customerId`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `stage_submissions` ADD CONSTRAINT `stage_submissions_submittedById_fkey` FOREIGN KEY (`submittedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `stage_reviews` ADD CONSTRAINT `stage_reviews_submissionId_reviewerContactId_fkey` FOREIGN KEY (`submissionId`, `reviewerContactId`) REFERENCES `stage_submissions`(`id`, `reviewerContactId`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `warehouses` ADD CONSTRAINT `warehouses_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customers` ADD CONSTRAINT `customers_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
