const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Storage for uploads
if (!fs.existsSync('./uploads')) {
    fs.mkdirSync('./uploads');
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, './uploads');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });

// Database Mock (In-memory for now)
let estimatesHistory = [];

// API Endpoints

// 1. Analyze Plan (Gemini Vision AI)
app.post('/api/analyze', upload.single('planImage'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No image provided' });
        }

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            console.log('No GEMINI_API_KEY provided. Falling back to mock data.');
            // Send mock data representing normalized coords
            return setTimeout(() => {
                res.json({
                    success: true,
                    objects: [
                        { id: 201, type: 'room', label: 'Living Room', x: 0.1, y: 0.1, w: 0.3, h: 0.3 },
                        { id: 202, type: 'room', label: 'Bedroom', x: 0.5, y: 0.1, w: 0.3, h: 0.3 },
                        { id: 203, type: 'door', x: 0.45, y: 0.25, size: 40, rotation: 0 },
                    ],
                    message: 'AI Analysis complete (mock fallback).'
                });
            }, 1500);
        }

        // Use Gemini to analyze the image
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

        const formatBody = {
            inlineData: {
                data: fs.readFileSync(req.file.path).toString("base64"),
                mimeType: req.file.mimetype
            }
        };

        const prompt = `
        Analyze this house floor plan. 
        Identify rooms, doors, walls, and windows.
        Provide a JSON output ONLY. The response must perfectly parse via JSON.parse().
        The JSON must be an array of objects matching this format:
        [
          { "type": "room", "label": "Living Room", "x": 0.1, "y": 0.2, "w": 0.3, "h": 0.3 },
          { "type": "door", "x": 0.4, "y": 0.2, "rotation": 90 },
          { "type": "window", "x": 0.1, "y": 0.5, "rotation": 0 },
          { "type": "wall", "x1": 0.1, "y1": 0.2, "x2": 0.4, "y2": 0.2 }
        ]
        Important guidelines:
        - The x, y, w, h, x1, y1, x2, y2 must be normalized percentages of the image size from 0.0 to 1.0. For example x=0.5 is the exact middle of the screen.
        - Label the rooms clearly based on text present or typical layout (e.g., "Bedroom", "Kitchen").
        - Only output valid JSON array, do not include markdown like \`\`\`json or any other text.
        `;

        const result = await model.generateContent([prompt, formatBody]);
        const responseText = result.response.text();
        
        let parsedObjects = [];
        try {
            // strip markdown formatting if model didn't follow instructions perfectly
            const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
            parsedObjects = JSON.parse(cleanJson);
            // Append random IDs to help canvas identity
            parsedObjects = parsedObjects.map(o => ({ ...o, id: Math.random().toString(36).substring(7) }));
        } catch (e) {
            console.error("Failed to parse Gemini response", responseText);
            parsedObjects = [];
        }

        // Clean up 
        if (fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }

        res.json({
            success: true,
            objects: parsedObjects,
            message: 'Analysis complete.'
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
    }
});

// 2. Save/Process Estimate
app.post('/api/estimate', (req, res) => {
    const { rooms, totalEstimate, language } = req.body;
    
    const newEstimate = {
        id: Date.now(),
        date: new Date().toISOString(),
        rooms,
        totalEstimate,
        language
    };

    estimatesHistory.push(newEstimate);
    res.json({ success: true, estimate: newEstimate });
});

// 3. Get History
app.get('/api/history', (req, res) => {
    res.json(estimatesHistory);
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
