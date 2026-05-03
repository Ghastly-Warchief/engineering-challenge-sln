const express = require('express');
const morgan = require('morgan');
const cors = require('cors');
const killPort = require('kill-port');
const path = require('path');
const itemsRouter = require('./routes/items');
const statsRouter = require('./routes/stats');

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 4001;

// Middleware
// Allow any localhost dev port so the Vite proxy / direct browser calls both work.
const ALLOWED_ORIGIN = process.env.FRONTEND_ORIGIN
    ? process.env.FRONTEND_ORIGIN
    : (origin, cb) => {
        if (!origin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
            return cb(null, true);
        }
        return cb(new Error(`Origin ${origin} not allowed`));
    };
app.use(cors({ origin: ALLOWED_ORIGIN }));
app.use(express.json());
app.use(morgan('dev'));

// Routes
app.use('/api/items', itemsRouter);
app.use('/api/stats', statsRouter);

// Serve static files in production
if (process.env.NODE_ENV === 'production') {
    app.use(express.static('client/build'));
    app.get('*', (req, res) => {
        res.sendFile(path.resolve(__dirname, 'client', 'build', 'index.html'));
    });
}

const startServer = (port) => {
    // Bind to IPv4 wildcard explicitly. Express/Node's default ("::") on
    // macOS produces an IPv6-only socket whose dual-stack behavior is flaky
    // for keep-alive proxies; 0.0.0.0 keeps `localhost` resolution simple.
    const server = app.listen(port, '0.0.0.0', () => {
        console.log(`Backend running on http://localhost:${port}`);
    });
    // Short, finite keep-alive: Node default is 5s. Keep that; do NOT set
    // 0 (which means "keep open forever" in Node and starves the proxy).
    server.keepAliveTimeout = 5_000;
    server.headersTimeout = 6_000;

    const shutdownHandler = (signal) => {
        console.log(`\nCaught ${signal}. Shutting down gracefully...`);
        server.close(() => {
            console.log('Server closed. Port released.');
            process.exit(0);
        });

        setTimeout(() => {
            console.error('Force exiting after timeout');
            process.exit(1);
        }, 5000);
    };

    process.on('SIGINT', () => shutdownHandler('SIGINT'));
    process.on('SIGTERM', () => shutdownHandler('SIGTERM'));
    process.on('uncaughtException', (err) => {
        console.error('Uncaught Exception:', err);
        shutdownHandler('uncaughtException');
    });
};

if (require.main === module) {
    // Kill port BEFORE starting server
    killPort(PORT, 'tcp')
        .then(() => {
            console.log(`Port ${PORT} killed. Starting fresh server...`);
            startServer(PORT);
        })
        .catch(() => {
            console.warn(`Port ${PORT} may not have been in use. Starting server anyway...`);
            startServer(PORT);
        });
}

module.exports = app;
