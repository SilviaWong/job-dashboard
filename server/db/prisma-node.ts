import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  __jobDashboardPrisma?: PrismaClient
}

export function getPrisma(event?: any): PrismaClient {
  if (!globalForPrisma.__jobDashboardPrisma) {
    globalForPrisma.__jobDashboardPrisma = new PrismaClient()
  }
  return globalForPrisma.__jobDashboardPrisma
}
