/**
 * Tebrazi by MicroMind — PM2 Ecosystem Config
 * 
 * Alternative to Docker for VPS/bare-metal deployment.
 * 
 * Usage:
 *   pm2 start ecosystem.config.js --env production
 *   pm2 save
 *   pm2 startup   # auto-start on reboot
 *
 * Monitoring:
 *   pm2 monit     # real-time dashboard
 *   pm2 logs      # stream logs
 *   pm2 status    # process list
 */

module.exports = {
    apps: [
        {
            name: 'tebrazi-api',
            script: 'server/src/index.js',
            cwd: __dirname,

            // Cluster mode — use all CPU cores
            instances: 'max',
            exec_mode: 'cluster',

            // Auto-restart
            autorestart: true,
            watch: false,
            max_memory_restart: '512M',
            max_restarts: 10,
            restart_delay: 5000,

            // Logging
            log_file: './logs/tebrazi-combined.log',
            out_file: './logs/tebrazi-out.log',
            error_file: './logs/tebrazi-error.log',
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            merge_logs: true,

            // Environment — Development
            env: {
                NODE_ENV: 'development',
                PORT: 3000,
            },

            // Environment — Production
            env_production: {
                NODE_ENV: 'production',
                PORT: 3000,
            },
        },
    ],
};
