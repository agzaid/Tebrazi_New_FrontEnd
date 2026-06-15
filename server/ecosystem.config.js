/**
 * PM2 Ecosystem Configuration
 * 
 * Production process manager for Tebrazi API.
 * Handles clustering, auto-restart, log rotation, and environment variables.
 * 
 * Usage:
 *   pm2 start ecosystem.config.js
 *   pm2 start ecosystem.config.js --env production
 *   pm2 reload ecosystem.config.js
 */
module.exports = {
    apps: [
        {
            name: 'tebrazi-api',
            script: 'src/index.js',
            instances: 'max',          // Use all CPU cores
            exec_mode: 'cluster',      // Cluster mode for load balancing
            autorestart: true,
            watch: false,              // Disable in production
            max_memory_restart: '500M',
            min_uptime: '10s',         // Min uptime before considered started
            max_restarts: 10,          // Max restarts before stopping
            restart_delay: 5000,       // 5s between restarts

            // Graceful shutdown
            kill_timeout: 10000,       // 10s to finish in-flight requests
            listen_timeout: 8000,

            // Log configuration
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            error_file: './logs/error.log',
            out_file: './logs/out.log',
            merge_logs: true,
            log_type: 'json',

            // Environment variables
            env: {
                NODE_ENV: 'development',
                PORT: 3000,
                LOG_LEVEL: 'debug',
            },
            env_staging: {
                NODE_ENV: 'staging',
                PORT: 3000,
                LOG_LEVEL: 'info',
            },
            env_production: {
                NODE_ENV: 'production',
                PORT: 3000,
                LOG_LEVEL: 'warn',
            },
        },
    ],
};
