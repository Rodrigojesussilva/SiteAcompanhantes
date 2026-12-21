import { Router } from 'express'
import { createHealthController, createLivenessController, createReadinessController } from '../controllers/health.controller.mjs'

export const createHealthRoutes = sequelize => {
  const router = Router()
  router.get('/health/live', createLivenessController())
  router.get('/health/ready', createReadinessController(sequelize))
  router.get('/health', createHealthController(sequelize))
  return router
}
