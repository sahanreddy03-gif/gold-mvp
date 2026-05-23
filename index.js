const express = require('express');
const crypto = require('crypto');
const db = require('./database');
const path = require('path');
const { generatePass } = require('./passGenerator');

const app = express();
app.use(express.json());
app.use(express.static('public'));

// Mock Restaurant Coordinates (Kreta)
const KRETA_LAT = 35.8989;
const KRETA_LNG = 14.5146;
const MAX_DISTANCE_KM = 0.05; // 50 meters

function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

// 1. Onboarding Endpoint
app.post('/api/onboard', async (req, res) => {
    const { phone_number } = req.body;
    if (!phone_number) return res.status(400).json({ error: 'Phone number required' });

    // Generate unique member ID
    const member_id = crypto.randomUUID();

    db.run('INSERT INTO users (phone_number, member_id) VALUES (?, ?)', [phone_number, member_id], async function(err) {
        if (err) {
            if (err.message.includes('UNIQUE')) {
                // Return existing pass for this phone number if they already have one
                db.get('SELECT member_id FROM users WHERE phone_number = ?', [phone_number], async (err, row) => {
                    const passBuffer = await generatePass(row.member_id);
                    res.setHeader('Content-Type', 'application/vnd.apple.pkpass');
                    return res.send(passBuffer);
                });
            } else {
                return res.status(500).json({ error: err.message });
            }
        } else {
            const passBuffer = await generatePass(member_id);
            res.setHeader('Content-Type', 'application/vnd.apple.pkpass');
            return res.send(passBuffer);
        }
    });
});

// 2. Check-in Endpoint
app.post('/api/checkin', (req, res) => {
    const { member_id, lat, lng } = req.body;
    
    if (!member_id || !lat || !lng) {
        return res.status(400).json({ error: 'Missing parameters' });
    }

    const distance = calculateDistance(lat, lng, KRETA_LAT, KRETA_LNG);
    
    if (distance > MAX_DISTANCE_KM) {
        return res.status(403).json({ error: 'You must be at the restaurant to check in.' });
    }

    // 12-hour anti-spam lock
    db.get('SELECT last_checkin FROM users WHERE member_id = ?', [member_id], (err, row) => {
        if (!row) return res.status(404).json({ error: 'User not found' });
        
        if (row.last_checkin) {
            const lastCheckinTime = new Date(row.last_checkin).getTime();
            const now = new Date().getTime();
            const hoursSince = (now - lastCheckinTime) / (1000 * 60 * 60);
            
            if (hoursSince < 12) {
                return res.status(429).json({ error: 'You can only check in once every 12 hours.' });
            }
        }

        // Update database
        db.run('UPDATE users SET visit_count = visit_count + 1, last_checkin = CURRENT_TIMESTAMP WHERE member_id = ?', [member_id], function(err) {
            db.run('INSERT INTO checkins (member_id, lat, lng) VALUES (?, ?, ?)', [member_id, lat, lng]);
            
            // Trigger 15-minute review hook (Mocked for now)
            setTimeout(() => {
                console.log(`[TRIGGER] Sending SMS Review Hook to member ${member_id}`);
            }, 1000 * 10); // 10 seconds for dev/testing

            return res.json({ success: true, message: 'Check-in successful! Enjoy your visit.' });
        });
    });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`GOLD Engine running on port ${PORT}`);
});
