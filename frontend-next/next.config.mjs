import { PHASE_PRODUCTION_BUILD } from "next/constants.js";
import { validateVercelEnvironment } from "./config/vercel-env.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
};

export default function config(phase) {
  if (phase === PHASE_PRODUCTION_BUILD) {
    validateVercelEnvironment(process.env);
  }
  return nextConfig;
}
