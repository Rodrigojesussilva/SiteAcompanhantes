module.exports = {
  ci: {
    collect: { url: ['http://127.0.0.1:4173/', 'http://127.0.0.1:4173/#perfis', 'http://127.0.0.1:4173/#seguranca'], startServerCommand: 'npm run preview', numberOfRuns: 1, settings: { preset: 'desktop' } },
    assert: { preset: 'lighthouse:recommended' },
    upload: { target: 'filesystem', outputDir: 'reports/lighthouse' },
  },
}
