import { useEffect, useState } from 'react';

// Only locally selected raster files are previewed. The object URL is never
// written to a profile, form value, article Markdown or the API.
export function useLocalImagePreview() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    if (typeof URL.createObjectURL === 'function') {
      const url = URL.createObjectURL(file);
      setPreview({file,url});
      return () => URL.revokeObjectURL(url);
    }
    // Older/test browsers without object URL support.
    const reader = new FileReader();
    let active = true;
    reader.onload = () => { if (active && typeof reader.result === 'string') setPreview({file,url:reader.result}); };
    reader.readAsDataURL(file);
    return () => { active=false; if(reader.readyState===1)reader.abort(); };
  }, [file]);
  const choose = selected => {
    if (!selected || !['image/jpeg','image/png','image/webp','image/gif'].includes(selected.type) || !selected.size || selected.size>5*1024*1024) throw new Error('Choose a JPEG, PNG, WebP or GIF image up to 5 MB.');
    setFile(selected);
  };
  return {src:preview?.file===file ? preview?.url||'' : '', choose, clear:()=>setFile(null)};
}
