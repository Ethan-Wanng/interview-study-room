'use client';

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PDF_PAGES = 30;

/** Extract plain text from a user-uploaded PDF, DOCX, TXT, or Markdown resume in the browser. */
export async function extractResumeFileText(file: File): Promise<string> {
 if (file.size > MAX_BYTES) {
  throw new Error('文件需小于 8 MB');
 }
 const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
 const buffer = await file.arrayBuffer();
 let raw = '';

 if (ext === 'docx') {
  const mammoth = await import('mammoth');
  raw = (await mammoth.extractRawText({ arrayBuffer: buffer })).value || '';
 } else if (ext === 'pdf') {
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const task = pdf.getDocument({ data: buffer });
  const doc = await task.promise;
  try {
   if (doc.numPages > MAX_PDF_PAGES) {
    throw new Error(`PDF 最多 ${MAX_PDF_PAGES} 页`);
   }
   for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    raw +=
     content.items
      .map(x => ('str' in x ? x.str + (x.hasEOL ? '\n' : ' ') : ''))
      .join('') + '\n';
   }
  } finally {
   await task.destroy();
  }
 } else if (ext === 'txt' || ext === 'md') {
  raw = new TextDecoder().decode(buffer);
 } else {
  throw new Error('仅支持 PDF、DOCX、TXT、MD 格式');
 }

 const normalized = raw
  .replace(/\r\n?/g, '\n')
  .split('\n')
  .map(l => l.replace(/[ \t\f\v]+/g, ' ').trim())
  .filter(Boolean)
  .join('\n')
  .slice(0, 10_000)
  .trim();

 if (normalized.length < 20) {
  throw new Error('未能提取到有效文字，扫描件请直接粘贴文本');
 }
 return normalized;
}
