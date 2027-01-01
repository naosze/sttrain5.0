import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type { StudentAccount } from './trackerService';
import { formatLocalDateTime } from './trackerService';

async function renderQrCanvas(url: string, size = 240): Promise<HTMLCanvasElement> {
  const qrCanvas = document.createElement('canvas');
  try {
    await QRCode.toCanvas(qrCanvas, url, {
      width: size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
  } catch {
    await QRCode.toCanvas(qrCanvas, url, {
      width: size,
      margin: 2,
      errorCorrectionLevel: 'L',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
  }
  return qrCanvas;
}

export async function buildStudentQrCardCanvas(
  student: StudentAccount,
  url: string
): Promise<HTMLCanvasElement> {
  const qrCanvas = await renderQrCanvas(url, 240);

  const card = document.createElement('canvas');
  card.width = 360;
  card.height = 440;
  const ctx = card.getContext('2d');
  if (!ctx) return card;

  // White background & crisp blue border matching reference HTML card
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 360, 440);
  ctx.strokeStyle = '#3B82F6';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 344, 424);

  // Header bar
  ctx.fillStyle = '#EFF6FF';
  ctx.fillRect(10, 10, 340, 46);
  ctx.fillStyle = '#1E40AF';
  ctx.font = 'bold 18px "PingFang HK","Microsoft JhengHei",sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('語言小火車 · 專屬登入卡', 180, 40);

  // QR matrix
  ctx.drawImage(qrCanvas, 60, 70, 240, 240);

  // Student name
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 28px "PingFang HK","Microsoft JhengHei",sans-serif';
  const displayName =
    student.studentName.length > 10
      ? `${student.studentName.slice(0, 10)}…`
      : student.studentName;
  ctx.fillText(displayName, 180, 352);

  // Group / note
  if (student.groupNote) {
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 16px "PingFang HK","Microsoft JhengHei",sans-serif';
    ctx.fillText(`組別：${student.groupNote}`, 180, 382);
  }

  // Footer hint
  ctx.fillStyle = '#64748B';
  ctx.font = '13px "PingFang HK","Microsoft JhengHei",sans-serif';
  ctx.fillText('請用手機或平板相機掃描即可開始', 180, 414);

  return card;
}

export async function generateStudentQrCardDataUrl(
  student: StudentAccount,
  url: string
): Promise<string> {
  const canvas = await buildStudentQrCardCanvas(student, url);
  return canvas.toDataURL('image/png');
}

export async function exportAllStudentQrPdf(
  students: StudentAccount[],
  urlBuilder: (student: StudentAccount) => string
): Promise<void> {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const cols = 2;
  const rows = 3;
  const perPage = cols * rows;
  const marginX = 12;
  const marginY = 12;
  const gapX = 8;
  const gapY = 8;
  const cardW = (210 - marginX * 2 - gapX * (cols - 1)) / cols;
  const cardH = (297 - marginY * 2 - gapY * (rows - 1)) / rows;

  for (let i = 0; i < students.length; i++) {
    if (i > 0 && i % perPage === 0) pdf.addPage();
    const idxInPage = i % perPage;
    const col = idxInPage % cols;
    const row = Math.floor(idxInPage / cols);
    const stu = students[i];
    const url = urlBuilder(stu);
    const canvas = await buildStudentQrCardCanvas(stu, url);
    const imgData = canvas.toDataURL('image/png');
    const drawH = Math.min(cardH, cardW * (440 / 360));
    const drawW = drawH * (360 / 440);
    const x = marginX + col * (cardW + gapX) + (cardW - drawW) / 2;
    const y = marginY + row * (cardH + gapY) + (cardH - drawH) / 2;
    pdf.addImage(imgData, 'PNG', x, y, drawW, drawH);
  }

  const dateStr = formatLocalDateTime(Date.now()).slice(0, 10);
  pdf.save(`學生專屬QR圖卡_${dateStr}.pdf`);
}
