import React, { useState, useEffect } from 'react';
import { Folder, File, Image as ImageIcon, FileText, FileCode, Trash2, Edit, Plus, Upload, Download, ChevronRight, Home, X } from 'lucide-react';
import { format } from 'date-fns';
import Markdown from 'react-markdown';

interface FileInfo {
  name: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: string;
  mimeType: string | null;
}

export default function FileManager() {
  const [currentPath, setCurrentPath] = useState('');
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [selectedFile, setSelectedFile] = useState<FileInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewContent, setPreviewContent] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  const fetchFiles = async (path: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/files?path=${encodeURIComponent(path)}`);
      if (!res.ok) throw new Error('Failed to fetch files');
      const data = await res.json();
      setFiles(data);
    } catch (err) {
      console.error(err);
      alert('Error fetching files');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiles(currentPath);
    setSelectedFile(null);
    setPreviewContent(null);
    setIsEditing(false);
  }, [currentPath]);

  const handleNavigate = (folderName: string) => {
    setCurrentPath(currentPath ? `${currentPath}/${folderName}` : folderName);
  };

  const handleNavigateUp = (index: number) => {
    if (index === -1) {
      setCurrentPath('');
      return;
    }
    const parts = currentPath.split('/');
    setCurrentPath(parts.slice(0, index + 1).join('/'));
  };

  const handleSelectFile = async (file: FileInfo) => {
    setSelectedFile(file);
    setIsEditing(false);
    setPreviewContent(null);

    const fullPath = currentPath ? `${currentPath}/${file.name}` : file.name;
    
    if (file.mimeType?.startsWith('text/') || file.mimeType === 'application/json' || file.name.endsWith('.md')) {
      try {
        const res = await fetch(`/api/file/text?path=${encodeURIComponent(fullPath)}`);
        if (res.ok) {
          const text = await res.text();
          setPreviewContent(text);
        }
      } catch (err) {
        console.error('Failed to load text content', err);
      }
    }
  };

  const handleDelete = async (e: React.MouseEvent, file: FileInfo) => {
    e.stopPropagation();
    if (!confirm(`Are you sure you want to delete ${file.name}?`)) return;
    
    const fullPath = currentPath ? `${currentPath}/${file.name}` : file.name;
    try {
      const res = await fetch(`/api/file?path=${encodeURIComponent(fullPath)}`, { method: 'DELETE' });
      if (res.ok) {
        fetchFiles(currentPath);
        if (selectedFile?.name === file.name) {
          setSelectedFile(null);
        }
      } else {
        alert('Failed to delete');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateFolder = async () => {
    const name = prompt('Folder name:');
    if (!name) return;
    try {
      await fetch('/api/folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: currentPath, name })
      });
      fetchFiles(currentPath);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateFile = async () => {
    const name = prompt('File name:');
    if (!name) return;
    try {
      await fetch('/api/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: currentPath, name, content: '' })
      });
      fetchFiles(currentPath);
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('path', currentPath);

    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      });
      if (res.ok) {
        fetchFiles(currentPath);
      } else {
        alert('Upload failed');
      }
    } catch (err) {
      console.error(err);
    }
    e.target.value = '';
  };

  const handleSaveEdit = async () => {
    if (!selectedFile || previewContent === null) return;
    const fullPath = currentPath ? `${currentPath}/${selectedFile.name}` : selectedFile.name;
    try {
      const res = await fetch('/api/file', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: fullPath, content: previewContent })
      });
      if (res.ok) {
        setIsEditing(false);
        fetchFiles(currentPath);
      } else {
        alert('Failed to save');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = (file: FileInfo) => {
    if (file.isDirectory) return <Folder className="w-5 h-5 text-blue-500" />;
    if (file.mimeType?.startsWith('image/')) return <ImageIcon className="w-5 h-5 text-green-500" />;
    if (file.name.endsWith('.md')) return <FileText className="w-5 h-5 text-purple-500" />;
    if (file.mimeType?.startsWith('text/') || file.mimeType === 'application/json') return <FileCode className="w-5 h-5 text-yellow-500" />;
    return <File className="w-5 h-5 text-gray-500" />;
  };

  const breadcrumbs = currentPath ? currentPath.split('/') : [];

  return (
    <div className="flex h-screen bg-gray-50 text-gray-900 font-sans">
      {/* Main File Explorer */}
      <div className={`flex-1 flex flex-col ${selectedFile ? 'hidden md:flex md:w-2/3' : 'w-full'}`}>
        {/* Header */}
        <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2 text-sm text-gray-600">
            <button onClick={() => handleNavigateUp(-1)} className="hover:text-blue-600 flex items-center">
              <Home className="w-4 h-4" />
            </button>
            {breadcrumbs.map((part, idx) => (
              <React.Fragment key={idx}>
                <ChevronRight className="w-4 h-4 text-gray-400" />
                <button 
                  onClick={() => handleNavigateUp(idx)}
                  className="hover:text-blue-600 font-medium"
                >
                  {part}
                </button>
              </React.Fragment>
            ))}
          </div>
          <div className="flex items-center space-x-3">
            <button onClick={handleCreateFolder} className="p-2 text-gray-600 hover:bg-gray-100 rounded-md flex items-center" title="New Folder">
              <Folder className="w-4 h-4 mr-1" /> <Plus className="w-3 h-3" />
            </button>
            <button onClick={handleCreateFile} className="p-2 text-gray-600 hover:bg-gray-100 rounded-md flex items-center" title="New File">
              <File className="w-4 h-4 mr-1" /> <Plus className="w-3 h-3" />
            </button>
            <label className="p-2 text-gray-600 hover:bg-gray-100 rounded-md flex items-center cursor-pointer" title="Upload File">
              <Upload className="w-4 h-4" />
              <input type="file" className="hidden" onChange={handleUpload} />
            </label>
          </div>
        </header>

        {/* File List */}
        <div className="flex-1 overflow-auto p-6">
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Size</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Modified</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading && files.length === 0 ? (
                  <tr><td colSpan={4} className="px-6 py-4 text-center text-gray-500">Loading...</td></tr>
                ) : files.length === 0 ? (
                  <tr><td colSpan={4} className="px-6 py-4 text-center text-gray-500">Empty directory</td></tr>
                ) : (
                  files.map((file) => (
                    <tr 
                      key={file.name} 
                      className={`hover:bg-gray-50 cursor-pointer ${selectedFile?.name === file.name ? 'bg-blue-50' : ''}`}
                      onClick={() => file.isDirectory ? handleNavigate(file.name) : handleSelectFile(file)}
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          {getFileIcon(file)}
                          <span className="ml-3 text-sm font-medium text-gray-900">{file.name}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {file.isDirectory ? '--' : formatSize(file.size)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {format(new Date(file.modifiedAt), 'MMM d, yyyy HH:mm')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <button 
                          onClick={(e) => handleDelete(e, file)}
                          className="text-red-600 hover:text-red-900 p-1 rounded hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Preview Pane */}
      {selectedFile && (
        <div className="w-full md:w-1/3 bg-white border-l border-gray-200 flex flex-col h-full shadow-xl z-10">
          <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between bg-gray-50">
            <h3 className="text-sm font-semibold text-gray-800 truncate pr-4">{selectedFile.name}</h3>
            <div className="flex items-center space-x-2">
              <a 
                href={`/api/file/content?path=${encodeURIComponent(currentPath ? `${currentPath}/${selectedFile.name}` : selectedFile.name)}`}
                download
                className="p-1.5 text-gray-500 hover:bg-gray-200 rounded"
                title="Download"
              >
                <Download className="w-4 h-4" />
              </a>
              <button onClick={() => setSelectedFile(null)} className="p-1.5 text-gray-500 hover:bg-gray-200 rounded">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          
          <div className="flex-1 overflow-auto p-4 bg-gray-100">
            {selectedFile.mimeType?.startsWith('image/') ? (
              <div className="flex items-center justify-center h-full">
                <img 
                  src={`/api/file/content?path=${encodeURIComponent(currentPath ? `${currentPath}/${selectedFile.name}` : selectedFile.name)}`} 
                  alt={selectedFile.name}
                  className="max-w-full max-h-full object-contain rounded shadow-sm"
                />
              </div>
            ) : selectedFile.mimeType === 'application/pdf' ? (
              <iframe 
                src={`/api/file/content?path=${encodeURIComponent(currentPath ? `${currentPath}/${selectedFile.name}` : selectedFile.name)}`}
                className="w-full h-full rounded shadow-sm border-0"
                title="PDF Preview"
              />
            ) : previewContent !== null ? (
              <div className="h-full flex flex-col bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-3 py-2 bg-gray-50 border-b border-gray-200 flex justify-end">
                  {isEditing ? (
                    <button onClick={handleSaveEdit} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700 font-medium">
                      Save Changes
                    </button>
                  ) : (
                    <button onClick={() => setIsEditing(true)} className="text-xs flex items-center text-gray-600 hover:text-gray-900 font-medium">
                      <Edit className="w-3 h-3 mr-1" /> Edit
                    </button>
                  )}
                </div>
                <div className="flex-1 overflow-auto p-4">
                  {isEditing ? (
                    <textarea 
                      value={previewContent}
                      onChange={(e) => setPreviewContent(e.target.value)}
                      className="w-full h-full resize-none outline-none font-mono text-sm text-gray-800"
                      spellCheck={false}
                    />
                  ) : selectedFile.name.endsWith('.md') ? (
                    <div className="prose prose-sm max-w-none">
                      <Markdown>{previewContent}</Markdown>
                    </div>
                  ) : (
                    <pre className="text-sm font-mono text-gray-800 whitespace-pre-wrap">{previewContent}</pre>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-gray-500">
                <File className="w-12 h-12 mb-4 text-gray-300" />
                <p>Preview not available</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
