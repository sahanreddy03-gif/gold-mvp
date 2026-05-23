const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'gold.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        console.log('Connected to SQLite database.');
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone_number TEXT UNIQUE,
            member_id TEXT UNIQUE,
            visit_count INTEGER DEFAULT 0,
            last_checkin DATETIME
        )`);
        
        db.run(`CREATE TABLE IF NOT EXISTS checkins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            member_id TEXT,
            checkin_time DATETIME DEFAULT CURRENT_TIMESTAMP,
            lat REAL,
            lng REAL,
            FOREIGN KEY(member_id) REFERENCES users(member_id)
        )`);
    }
});

module.exports = db;
