const express = require('express');
const cors = require('cors');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Pastikan folder temp tersedia
const tempDir = path.join(__dirname, 'temp');
if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
}

// Endpoint utama untuk memotong video
app.post('/api/trim', (req, res) => {
    const { videoId, url, startTime, endTime, duration, format, resolution } = req.body;

    if (!url || !startTime || !endTime) {
        return res.status(400).json({ error: 'Parameter URL, waktu mulai, dan waktu selesai wajib diisi.' });
    }

    // Batasi durasi maksimal 10 menit (600 detik) agar server tidak kehabisan memori
    if (parseFloat(duration) > 600) {
        return res.status(400).json({ error: 'Maksimal durasi potongan adalah 10 menit.' });
    }

    const jobId = `${videoId || 'clip'}-${Date.now()}`;
    const ext = format === 'mp3' ? 'mp3' : 'mp4';
    const outputFilePath = path.join(tempDir, `${jobId}.${ext}`);
    const sectionArg = `*${startTime}-${endTime}`;

    let ytdlpArgs = [
        '--no-playlist',
        '--download-sections', sectionArg,
        '--force-keyframes-at-cuts',
        '-o', outputFilePath,
        url
    ];

    if (ext === 'mp3') {
        ytdlpArgs.unshift('-x', '--audio-format', 'mp3', '--audio-quality', '0');
    } else {
        const resNumber = parseInt(resolution) || 720;
        const formatSelector = `bestvideo[height<=${resNumber}][ext=mp4]+bestaudio[ext=m4a]/best[height<=${resNumber}][ext=mp4]/best`;
        ytdlpArgs.unshift('-f', formatSelector, '--merge-output-format', 'mp4');
    }

    console.log(`[PROSES] Memulai pemotongan: ${jobId} (${sectionArg} | ${resolution})`);

    execFile('yt-dlp', ytdlpArgs, { timeout: 300000 }, (error, stdout, stderr) => {
        if (error) {
            console.error('[ERROR yt-dlp]:', stderr || error.message);
            return res.status(500).json({ error: 'Gagal memproses video. Pastikan yt-dlp dan ffmpeg terinstal atau video tidak dibatasi.' });
        }

        if (!fs.existsSync(outputFilePath)) {
            return res.status(500).json({ error: 'File hasil potongan tidak ditemukan di server.' });
        }

        res.download(outputFilePath, `clip-${videoId || 'video'}.${ext}`, (err) => {
            if (err) console.error('[ERROR Download]:', err);
            // Hapus file sementara setelah selesai diunduh
            fs.unlink(outputFilePath, () => {});
        });
    });
});

app.listen(PORT, () => {
    console.log(`Server ClipCutter berjalan di http://localhost:${PORT}`);
});
