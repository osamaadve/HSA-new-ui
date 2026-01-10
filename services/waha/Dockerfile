# WAHA Docker image for Render deployment
# Using the official WAHA Core image as base

FROM devlikeapro/waha:latest

# Expose the default WAHA port
EXPOSE 3000

# Health check for Render
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:3000/health || exit 1
