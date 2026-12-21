export const createLivenessController = () => (_req, res) => {
  res.json({ status: 'ok' })
}

export const createReadinessController = sequelize => async (_req, res) => {
  try {
    await sequelize.authenticate()
    res.json({ status: 'ready', checks: { database: 'connected' } })
  } catch {
    res.status(503).json({ status: 'unavailable', checks: { database: 'unavailable' } })
  }
}

// Keep the legacy endpoint shape for existing monitors while reporting outages.
export const createHealthController = sequelize => async (_req, res) => {
  try {
    await sequelize.authenticate()
    res.json({ status: 'ok', database: 'connected' })
  } catch {
    res.status(503).json({ status: 'unavailable', database: 'unavailable' })
  }
}
