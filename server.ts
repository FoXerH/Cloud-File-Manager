import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs/promises';
import path from 'path';
import multer from 'multer';
import mime from 'mime-types';
import os from 'os';

const app = express();
app.use(express.json());

const PORT = 3000;
const BASE_DIR = path.resolve(process.env.MANAGE_DIR || './managed_files');

// Ensure base dir exists
fs.mkdir(BASE_DIR, { recursive: true }).catch(console.error);

const getSafePath = (userPath: string) => {
  // Prevent directory traversal
  const normalized = path.normalize(userPath || '').replace(/^(\.\.(\/|\\|$))+/, '');
  
  // If the user provides an absolute path, path.resolve might jump out of BASE_DIR.
  // To prevent this, we join it with BASE_DIR instead, or strip leading slashes.
  const stripped = normalized.replace(/^([a-zA-Z]:\\|\/|\\)+/, '');
  const resolved = path.resolve(BASE_DIR, stripped);
  
  if (resolved !== BASE_DIR && !resolved.startsWith(BASE_DIR + path.sep)) {
    throw new Error('Unauthorized path');
  }
  return resolved;
};

// --- API Routes ---

app.get('/api/files', async (req, res) => {
  try {
    const dirPath = getSafePath(req.query.path as string);
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    
    const files = await Promise.all(entries.map(async (entry) => {
      const fullPath = path.join(dirPath, entry.name);
      try {
        const stats = await fs.stat(fullPath);
        return {
          name: entry.name,
          isDirectory: entry.isDirectory(),
          size: stats.size,
          modifiedAt: stats.mtime,
          mimeType: entry.isDirectory() ? null : mime.lookup(entry.name) || 'application/octet-stream'
        };
      } catch (err) {
        return null; // Skip files we can't stat
      }
    }));
    
    const validFiles = files.filter(Boolean) as any[];
    
    // Sort: folders first, then alphabetical
    validFiles.sort((a, b) => {
      if (a.isDirectory === b.isDirectory) return a.name.localeCompare(b.name);
      return a.isDirectory ? -1 : 1;
    });
    
    res.json(validFiles);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/file/content', (req, res) => {
  try {
    const filePath = getSafePath(req.query.path as string);
    res.sendFile(filePath);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/file/text', async (req, res) => {
  try {
    const filePath = getSafePath(req.query.path as string);
    const content = await fs.readFile(filePath, 'utf-8');
    res.send(content);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/folder', async (req, res) => {
  try {
    const folderPath = getSafePath(path.join(req.body.path || '', req.body.name));
    await fs.mkdir(folderPath, { recursive: true });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/file', async (req, res) => {
  try {
    const filePath = getSafePath(path.join(req.body.path || '', req.body.name));
    await fs.writeFile(filePath, req.body.content || '');
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/file', async (req, res) => {
  try {
    const filePath = getSafePath(req.body.path);
    await fs.writeFile(filePath, req.body.content);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/rename', async (req, res) => {
  try {
    const oldPath = getSafePath(req.body.oldPath);
    const newPath = getSafePath(req.body.newPath);
    await fs.rename(oldPath, newPath);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/file', async (req, res) => {
  try {
    const filePath = getSafePath(req.query.path as string);
    await fs.rm(filePath, { recursive: true, force: true });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

const upload = multer({ dest: os.tmpdir() });
app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) throw new Error('No file uploaded');
    const targetDir = getSafePath(req.body.path || '');
    const targetPath = path.join(targetDir, req.file.originalname);
    await fs.copyFile(req.file.path, targetPath);
    await fs.unlink(req.file.path);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// --- Vite Middleware ---
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
