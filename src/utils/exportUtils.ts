import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  HUT40_LOGO_URL,
  SCHOOL_LOGO_URL,
  type AppSettings,
  type ClassRoom,
  type Competition,
  type FutsalPlayer,
  type FutsalTeam,
  type JudgePublicProfile,
  type JudgingCriteria,
  type MatchResult,
  type MatchScheduleItem,
  type Participant,
  type ScoreRecord,
  type WinnerRecord,
} from '../types';
import type { ClassStandingRow, ParticipantRecapRow } from './scoring';
import { getMatchStatusLabel } from './bracketGenerator';

async function loadImageDataUrl(src: string): Promise<string | null> {
  if (src.startsWith('data:image/')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function addOfficialHeader(
  doc: jsPDF,
  settings: AppSettings,
  reportTitle: string,
  subtitle: string
): Promise<number> {
  const logo = await loadImageDataUrl(settings.schoolLogoDataUrl || SCHOOL_LOGO_URL);
  const hutLogo = await loadImageDataUrl(settings.hutLogoDataUrl || HUT40_LOGO_URL);
  if (logo) {
    doc.addImage(logo, 'JPEG', 14, 10, 21, 21);
  }
  if (hutLogo) {
    const pageW = doc.internal.pageSize.getWidth();
    doc.addImage(hutLogo, 'JPEG', pageW - 35, 10, 21, 21);
  }
  const centerX = doc.internal.pageSize.getWidth() / 2;
  doc.setTextColor(15, 33, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('PEMERINTAH PROVINSI BALI', centerX, 14, { align: 'center' });
  doc.setFontSize(14);
  doc.setTextColor(123, 17, 36);
  doc.text((settings.schoolName || 'SMA NEGERI 1 TEJAKULA').toUpperCase(), centerX, 20, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(60, 65, 75);
  doc.text('PANITIA HUT SMA NEGERI 1 TEJAKULA KE-40 TAHUN 2027', centerX, 25, { align: 'center' });
  doc.text(settings.venue || 'Tejakula, Buleleng, Bali', centerX, 29.5, { align: 'center' });

  const pageW = doc.internal.pageSize.getWidth();
  doc.setDrawColor(15, 33, 66);
  doc.setLineWidth(0.8);
  doc.line(14, 34, pageW - 14, 34);
  doc.setDrawColor(184, 134, 11);
  doc.setLineWidth(0.35);
  doc.line(14, 35.5, pageW - 14, 35.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 33, 66);
  doc.text(reportTitle.toUpperCase(), centerX, 43, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(75, 85, 99);
  doc.text(subtitle, centerX, 48.5, { align: 'center' });
  return 54;
}

function addSignatureBlock(
  doc: jsPDF,
  settings: AppSettings,
  judgeLabel: string = 'Perwakilan Dewan Juri'
) {
  const finalY = Math.min(((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 180) + 14, 248);
  if (finalY > 245) {
    doc.addPage();
  }
  const y = finalY > 245 ? 30 : finalY;
  const dateLabel = `Tejakula, ${new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })}`;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', 48, y, { align: 'center' });
  doc.text(judgeLabel, 48, y + 5, { align: 'center' });
  doc.text(dateLabel, 156, y, { align: 'center' });
  doc.text('Ketua Panitia HUT ke-40', 156, y + 5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.text('( _________________________ )', 48, y + 27, { align: 'center' });
  doc.text(settings.chairmanName || 'I Ketut Darma Putra, S.Pd., M.Pd.', 156, y + 27, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(settings.chairmanNip || 'NIP. -', 156, y + 32, { align: 'center' });
}

// 1. Formulir Penilaian Juri (PDF)
export async function exportJudgeFormPDF(
  settings: AppSettings,
  comp: Competition,
  criteria: JudgingCriteria[],
  participants: Participant[]
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await addOfficialHeader(
    doc,
    settings,
    'FORMULIR PENILAIAN DEWAN JURI',
    `Cabang Lomba: ${comp.name} · Tanggal: ${comp.scheduleDate || 'Agustus 2027'}`
  );
  const sortedCriteria = [...criteria].sort((a, b) => a.order - b.order);
  const sortedP = [...participants].sort((a, b) => a.drawNumber - b.drawNumber);

  const head = [
    ['No', 'Undian', 'Peserta / Kelas', ...sortedCriteria.map((c) => `${c.name}\n(${c.weight}%)`), 'Total'],
  ];
  const body = sortedP.map((p, idx) => [
    String(idx + 1),
    String(p.drawNumber),
    `${p.name} (${p.className})`,
    ...sortedCriteria.map(() => ''),
    '',
  ]);

  autoTable(doc, {
    startY,
    head,
    body,
    styles: { fontSize: 8, cellPadding: 2.5, lineColor: [200, 200, 200], lineWidth: 0.2 },
    headStyles: { fillColor: [15, 33, 66], textColor: 255, halign: 'center' },
    columnStyles: { 0: { halign: 'center', cellWidth: 8 }, 1: { halign: 'center', cellWidth: 12 } },
  });

  addSignatureBlock(doc, settings, 'Juri Penilai');
  doc.save(`Formulir-Penilaian-${comp.id}.pdf`);
}

// 2. Daftar Peserta (PDF)
export async function exportParticipantsPDF(
  settings: AppSettings,
  compName: string,
  rows: Array<{ drawNumber: number; name: string; className: string; detail: string; coach: string }>
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await addOfficialHeader(
    doc,
    settings,
    'DAFTAR PESERTA PERLOMBAAN',
    `Cabang Lomba: ${compName} · Tahun 2027`
  );
  autoTable(doc, {
    startY,
    head: [['No', 'No. Undian', 'Nama Peserta / Tim', 'Kelas', 'Anggota / Kapten', 'Pendamping']],
    body: rows.map((r, i) => [String(i + 1), String(r.drawNumber), r.name, r.className, r.detail, r.coach]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [123, 17, 36], textColor: 255 },
  });
  addSignatureBlock(doc, settings, 'Koordinator Lomba');
  doc.save(`Daftar-Peserta-${compName.replace(/\s+/g, '-')}.pdf`);
}

// 3. Jadwal Perlombaan (PDF)
export async function exportSchedulePDF(
  settings: AppSettings,
  schedules: MatchScheduleItem[],
  compMap: Record<string, string>
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await addOfficialHeader(
    doc,
    settings,
    'JADWAL RANGKAIAN PERLOMBAAN',
    `HUT SMA Negeri 1 Tejakula ke-40 · ${settings.eventDate || '16 – 21 Agustus 2027'}`
  );
  autoTable(doc, {
    startY,
    head: [['No', 'Tanggal', 'Waktu', 'Cabang Lomba', 'Agenda', 'Lokasi', 'Status']],
    body: schedules.map((s, i) => [
      String(i + 1),
      s.date,
      s.time,
      compMap[s.competitionId] || s.competitionId,
      s.title,
      s.venue,
      getMatchStatusLabel(s.status),
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 33, 66], textColor: 255 },
  });
  addSignatureBlock(doc, settings, 'Sekretaris Panitia');
  doc.save('Jadwal-Perlombaan-HUT40-SMANTEK-2027.pdf');
}

// 4. Rekap Nilai & Berita Acara (PDF)
export async function exportRecapPDF(
  settings: AppSettings,
  comp: Competition,
  judges: JudgePublicProfile[],
  recap: ParticipantRecapRow[],
  isBeritaAcara = false
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const title = isBeritaAcara
    ? 'BERITA ACARA HASIL PERLOMBAAN'
    : 'REKAPITULASI NILAI DAN PERINGKAT';
  const startY = await addOfficialHeader(
    doc,
    settings,
    title,
    `Cabang Lomba: ${comp.name} · ${comp.scheduleDate || 'Agustus 2027'} · ${comp.venue || 'SMAN 1 Tejakula'}`
  );

  const compJudges = judges.filter((j) => j.competitionId === comp.id);
  const head = [
    [
      'Rank',
      'Undian',
      'Peserta / Kelas',
      ...compJudges.map((j) => `${j.code}\n${j.name.slice(0, 14)}`),
      'Rata-Rata',
      ...(comp.hasPenalty ? ['Pengurangan'] : []),
      'Nilai Akhir',
      'Keterangan',
    ],
  ];
  const body = recap.map((r) => [
    r.rank > 0 ? String(r.rank) : '-',
    String(r.participant.drawNumber),
    `${r.participant.name} (${r.participant.className})`,
    ...compJudges.map((j) =>
      r.judgeTotals[j.id] !== undefined ? r.judgeTotals[j.id].toFixed(2) : '-'
    ),
    r.judgeCount > 0 ? r.averageScore.toFixed(2) : '-',
    ...(comp.hasPenalty ? [r.penaltyPoints > 0 ? `-${r.penaltyPoints.toFixed(2)}` : '0'] : []),
    r.judgeCount > 0 ? r.finalScore.toFixed(2) : '-',
    r.awardLabel,
  ]);

  autoTable(doc, {
    startY,
    head,
    body,
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 33, 66], textColor: 255, halign: 'center' },
  });

  if (isBeritaAcara) {
    const afterY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120) + 8;
    doc.setFontSize(9);
    doc.setTextColor(40, 45, 55);
    doc.text(
      `Demikian Berita Acara hasil perlombaan ${comp.name} dalam rangka HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027 ini dibuat dengan sebenar-benarnya dan bersifat sah.`,
      14,
      afterY,
      { maxWidth: 265 }
    );
  }

  addSignatureBlock(doc, settings, 'Ketua Dewan Juri');
  doc.save(`${isBeritaAcara ? 'Berita-Acara' : 'Rekap-Nilai'}-${comp.id}.pdf`);
}

// 5. Daftar Pemenang Keseluruhan (PDF)
export async function exportWinnersPDF(settings: AppSettings, winners: WinnerRecord[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await addOfficialHeader(
    doc,
    settings,
    'REKAPITULASI DAFTAR PEMENANG LOMBA',
    `HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027 · ${settings.eventDate || ''}`
  );
  autoTable(doc, {
    startY,
    head: [['No', 'Cabang Lomba', 'Juara 1', 'Juara 2', 'Juara 3', 'Status']],
    body: winners.map((w, i) => [
      String(i + 1),
      w.competitionName,
      w.juara1 || '-',
      w.juara2 || '-',
      w.juara3 || '-',
      w.isOfficial ? 'Disahkan' : 'Sementara',
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [123, 17, 36], textColor: 255 },
  });
  addSignatureBlock(doc, settings, 'Sekretaris Panitia');
  doc.save('Daftar-Pemenang-HUT40-SMANTEK-2027.pdf');
}

// 6. Hasil Pertandingan Futsal Putri + Top Scorer (PDF)
export async function exportFutsalResultsPDF(
  settings: AppSettings,
  matches: MatchResult[],
  players: FutsalPlayer[]
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await addOfficialHeader(
    doc,
    settings,
    'HASIL PERTANDINGAN FUTSAL PUTRI',
    'Sistem Gugur 23 Tim · HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027'
  );
  const sorted = [...matches].sort((a, b) => a.matchNumber - b.matchNumber);
  autoTable(doc, {
    startY,
    head: [['No', 'Pertandingan', 'Tim A', 'Skor', 'Tim B', 'Status']],
    body: sorted.map((m) => [
      String(m.matchNumber),
      m.roundLabel,
      m.teamAName || 'TBD',
      m.status === 'selesai' && (m.penaltyA || m.penaltyB)
        ? `${m.scoreA} - ${m.scoreB} (Pen ${m.penaltyA ?? 0}-${m.penaltyB ?? 0})`
        : `${m.scoreA} - ${m.scoreB}`,
      m.teamBName || 'TBD',
      getMatchStatusLabel(m.status),
    ]),
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 33, 66], textColor: 255 },
  });

  const topScorers = [...players].filter((p) => p.goals > 0).sort((a, b) => b.goals - a.goals).slice(0, 10);
  if (topScorers.length > 0) {
    const nextY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150) + 10;
    autoTable(doc, {
      startY: nextY,
      head: [['No', 'Pencetak Gol', 'Tim', 'No. Punggung', 'Gol', 'Kuning', 'Merah']],
      body: topScorers.map((p, i) => [
        String(i + 1),
        p.name,
        p.teamName,
        String(p.jerseyNumber),
        String(p.goals),
        String(p.yellowCards),
        String(p.redCards),
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.2 },
      headStyles: { fillColor: [123, 17, 36], textColor: 255 },
    });
  }

  addSignatureBlock(doc, settings, 'Koordinator Futsal Putri');
  doc.save('Hasil-Futsal-Putri-HUT40-SMANTEK-2027.pdf');
}

// 7. Ekspor Excel Workbook Lengkap (.xlsx)
export function exportFullExcelWorkbook(payload: {
  competitions: Competition[];
  participants: Participant[];
  teams: FutsalTeam[];
  players: FutsalPlayer[];
  scores: ScoreRecord[];
  matches: MatchResult[];
  schedules: MatchScheduleItem[];
  winners: WinnerRecord[];
}) {
  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      payload.winners.map((w, i) => ({
        No: i + 1,
        'Cabang Lomba': w.competitionName,
        'Juara 1': w.juara1,
        'Juara 2': w.juara2,
        'Juara 3': w.juara3,
        Status: w.isOfficial ? 'Disahkan' : 'Sementara',
      }))
    ),
    'Rekap Juara'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      payload.participants.map((p, i) => ({
        No: i + 1,
        Cabang: p.competitionId,
        'No. Undian': p.drawNumber,
        Peserta: p.name,
        Kelas: p.className,
        Anggota: p.members || '',
        Pengurangan: p.penaltyPoints,
        Penyisihan: p.scorePenyisihan ?? '',
        Semifinal: p.scoreSemifinal ?? '',
        Final: p.scoreFinal ?? '',
      }))
    ),
    'Peserta Lomba'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      payload.scores.map((s) => ({
        Cabang: s.competitionId,
        PesertaID: s.participantId,
        Juri: s.judgeName,
        'Nilai Bobot': s.weightedTotal,
        Catatan: s.notes || '',
        Terkunci: s.isLocked ? 'Ya' : 'Tidak',
      }))
    ),
    'Nilai Juri'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      payload.teams.map((t, i) => ({
        No: i + 1,
        'No. Undian': t.drawNumber,
        'Nama Tim': t.name,
        Kelas: t.className,
        Kapten: t.captainName,
        Pendamping: t.coachName || '',
        BYE: t.isBye ? 'Ya (16 Besar)' : 'Tidak (Pendahuluan)',
      }))
    ),
    'Tim Futsal 23'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      payload.matches
        .slice()
        .sort((a, b) => a.matchNumber - b.matchNumber)
        .map((m) => ({
          No: m.matchNumber,
          Babak: m.roundLabel,
          Tanggal: m.scheduledDate || '',
          Waktu: m.scheduledTime || '',
          'Tim A': m.teamAName || 'TBD',
          'Skor A': m.scoreA,
          'Skor B': m.scoreB,
          'Tim B': m.teamBName || 'TBD',
          Pemenang: m.winnerName || '',
          Status: getMatchStatusLabel(m.status),
        }))
    ),
    'Pertandingan Futsal'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      payload.players.map((p) => ({
        Pemain: p.name,
        Tim: p.teamName,
        'No. Punggung': p.jerseyNumber,
        Posisi: p.position || '',
        Gol: p.goals,
        'Kartu Kuning': p.yellowCards,
        'Kartu Merah': p.redCards,
      }))
    ),
    'Statistik Pemain'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      payload.schedules.map((s) => ({
        Tanggal: s.date,
        Waktu: s.time,
        Cabang: s.competitionId,
        Agenda: s.title,
        Lokasi: s.venue,
        Status: getMatchStatusLabel(s.status),
      }))
    ),
    'Jadwal'
  );

  XLSX.writeFile(wb, 'Laporan-Lengkap-HUT40-SMANTEK-2027.xlsx');
}

// 8. Backup Seluruh Database (JSON)
export function downloadJsonBackup(data: Record<string, unknown>) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-hut40-smantek-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// 9. Daftar 23 Kelas (PDF)
export async function exportClassesPDF(
  settings: AppSettings,
  classes: ClassRoom[],
  compMap: Record<string, string>
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await addOfficialHeader(
    doc,
    settings,
    'DAFTAR 23 KELAS PESERTA KEGIATAN',
    `HUT SMA Negeri 1 Tejakula ke-40 Tahun 2027 · Total: ${classes.length} Kelas`
  );
  autoTable(doc, {
    startY,
    head: [['No', 'Kelas', 'Tingkat', 'Wali Kelas', 'Ketua Kelas', 'Lomba Diikuti', 'Status']],
    body: classes.map((c, i) => [
      String(i + 1),
      c.name,
      `Kelas ${c.grade}`,
      c.homeroomTeacher,
      c.classLeader,
      c.competitionIds.map((id) => compMap[id] || id).join(', '),
      c.participationStatus === 'aktif' ? 'Aktif' : 'Non-aktif',
    ]),
    styles: { fontSize: 7.5, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 33, 66], textColor: 255 },
  });
  addSignatureBlock(doc, settings, 'Sekretaris Panitia');
  doc.save('Daftar-23-Kelas-HUT40-SMANTEK-2027.pdf');
}

// 10. Klasemen Prestasi Antarkelas (PDF)
export async function exportClassStandingsPDF(
  settings: AppSettings,
  standings: ClassStandingRow[]
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const j1 = settings.pointsJuara1 ?? 5;
  const j2 = settings.pointsJuara2 ?? 3;
  const j3 = settings.pointsJuara3 ?? 1;
  const startY = await addOfficialHeader(
    doc,
    settings,
    'KLASEMEN PRESTASI ANTARKELAS',
    `Sistem Poin: Juara 1 = ${j1} · Juara 2 = ${j2} · Juara 3 = ${j3} · Tahun 2027`
  );
  autoTable(doc, {
    startY,
    head: [['Peringkat', 'Kelas', 'Tingkat', 'Juara 1', 'Juara 2', 'Juara 3', 'Total Poin']],
    body: standings.map((r) => [
      r.isTie ? `${r.rank} (Seri)` : String(r.rank),
      r.classRoom.name,
      `Kelas ${r.classRoom.grade}`,
      String(r.juara1),
      String(r.juara2),
      String(r.juara3),
      String(r.totalPoints),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [123, 17, 36], textColor: 255, halign: 'center' },
    columnStyles: {
      0: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'center', fontStyle: 'bold' },
    },
  });
  addSignatureBlock(doc, settings, 'Ketua Panitia HUT ke-40');
  doc.save('Klasemen-Prestasi-Kelas-HUT40-SMANTEK-2027.pdf');
}

// 11. Bagan Pertandingan Futsal Putri (PDF Landscape)
export async function exportBracketPDF(
  settings: AppSettings,
  matches: MatchResult[]
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const startY = await addOfficialHeader(
    doc,
    settings,
    'BAGAN & JADWAL SISTEM GUGUR FUTSAL PUTRI',
    '23 Kelas Peserta · 7 Laga Pendahuluan · 9 BYE ke 16 Besar · Tahun 2027'
  );
  const sorted = [...matches].sort((a, b) => a.roundOrder - b.roundOrder || a.matchNumber - b.matchNumber);
  autoTable(doc, {
    startY,
    head: [['Match', 'Babak', 'Tanggal', 'Jam', 'Tim A (Kelas)', 'Skor', 'Tim B (Kelas)', 'Pemenang', 'Status']],
    body: sorted.map((m) => [
      `#${m.matchNumber} (${m.id})`,
      m.roundLabel,
      m.scheduledDate || '-',
      m.scheduledTime || '-',
      m.teamAName || 'TBD',
      `${m.scoreA} – ${m.scoreB}`,
      m.teamBName || 'TBD',
      m.winnerName || '-',
      getMatchStatusLabel(m.status),
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [15, 33, 66], textColor: 255 },
  });
  addSignatureBlock(doc, settings, 'Koordinator Futsal Putri');
  doc.save('Bagan-Futsal-Putri-HUT40-SMANTEK-2027.pdf');
}

// 12. Sertifikat / Piagam Digital Resmi (6 Template + Tanda Tangan + Cap Sekolah)
export type CertificateTemplateType = 'Juara 1' | 'Juara 2' | 'Juara 3' | 'Peserta' | 'Juri' | 'Panitia';

export interface CertificatePayload {
  winnerName: string;
  awardLabel: string;
  competitionName: string;
  certificateNo?: string;
  template?: CertificateTemplateType;
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  return dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
}

async function renderCertificatePage(
  doc: jsPDF,
  settings: AppSettings,
  payload: CertificatePayload,
  assets: {
    schoolLogo: string | null;
    hutLogo: string | null;
    principalSig: string | null;
    chairmanSig: string | null;
    schoolStamp: string | null;
  }
) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const template = payload.template || (payload.awardLabel as CertificateTemplateType) || 'Juara 1';

  // Background + institutional triple border tailored slightly by template
  const accentColor: [number, number, number] =
    template === 'Juara 1'
      ? [184, 134, 11]
      : template === 'Juara 2'
      ? [100, 116, 139]
      : template === 'Juara 3'
      ? [146, 64, 14]
      : template === 'Juri'
      ? [15, 33, 66]
      : template === 'Panitia'
      ? [123, 17, 36]
      : [21, 128, 61];

  doc.setFillColor(253, 252, 249);
  doc.rect(0, 0, w, h, 'F');
  doc.setDrawColor(15, 33, 66);
  doc.setLineWidth(2.2);
  doc.rect(10, 10, w - 20, h - 20);
  doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
  doc.setLineWidth(1.0);
  doc.rect(14, 14, w - 28, h - 28);
  doc.setDrawColor(123, 17, 36);
  doc.setLineWidth(0.35);
  doc.rect(17, 17, w - 34, h - 34);

  if (assets.schoolLogo) doc.addImage(assets.schoolLogo, getImageFormat(assets.schoolLogo), 26, 22, 24, 24);
  if (assets.hutLogo) doc.addImage(assets.hutLogo, getImageFormat(assets.hutLogo), w - 50, 22, 24, 24);

  const eventYear = settings.eventYear || '2027';
  doc.setTextColor(15, 33, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('PEMERINTAH PROVINSI BALI · DINAS PENDIDIKAN, KEPEMUDAAN DAN OLAHRAGA', w / 2, 29, { align: 'center' });
  doc.setFontSize(15);
  doc.setTextColor(123, 17, 36);
  doc.text((settings.schoolName || 'SMA NEGERI 1 TEJAKULA').toUpperCase(), w / 2, 37, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(75, 85, 99);
  doc.text(`Nomor: ${payload.certificateNo || `40/PAN-HUT/SMANTEK/VIII/${eventYear}`}`, w / 2, 44, { align: 'center' });

  const heading =
    template === 'Juara 1' || template === 'Juara 2' || template === 'Juara 3'
      ? 'PIAGAM PENGHARGAAN'
      : 'SERTIFIKAT PENGHARGAAN';

  doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(32);
  doc.text(heading, w / 2, 66, { align: 'center' });

  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text('Diberikan dengan bangga kepada:', w / 2, 80, { align: 'center' });

  doc.setTextColor(15, 33, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(25);
  doc.text(payload.winnerName.toUpperCase(), w / 2, 95, { align: 'center' });

  doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
  doc.setLineWidth(0.6);
  doc.line(w / 2 - 72, 99, w / 2 + 72, 99);

  const verbLine =
    template === 'Juri'
      ? 'Atas dedikasi dan kontribusi sebagai'
      : template === 'Panitia'
      ? 'Atas pengabdian dan kerja keras sebagai'
      : template === 'Peserta'
      ? 'Atas partisipasi aktif sebagai'
      : 'Atas prestasi yang gemilang sebagai';

  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text(verbLine, w / 2, 111, { align: 'center' });

  doc.setTextColor(123, 17, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(payload.awardLabel.toUpperCase(), w / 2, 122, { align: 'center' });

  doc.setTextColor(15, 33, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`Cabang / Kegiatan: ${payload.competitionName}`, w / 2, 132, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(75, 85, 99);
  doc.text(
    `Dalam rangka memperingati ${settings.eventTitle || `HUT SMA Negeri 1 Tejakula ke-40 Tahun ${eventYear}`} · ${settings.eventDate || `Agustus ${eventYear}`}`,
    w / 2,
    141,
    { align: 'center' }
  );

  // Dual Signature block + Optional Uploaded Signatures & School Stamp
  const sigY = 156;
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  doc.text('Mengetahui,', 72, sigY, { align: 'center' });
  doc.text(`Kepala ${settings.schoolName || 'SMA Negeri 1 Tejakula'}`, 72, sigY + 5, { align: 'center' });
  doc.text(
    `Tejakula, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    w - 72,
    sigY,
    { align: 'center' }
  );
  doc.text('Ketua Panitia HUT ke-40', w - 72, sigY + 5, { align: 'center' });

  if (assets.schoolStamp) {
    doc.addImage(assets.schoolStamp, getImageFormat(assets.schoolStamp), 44, sigY + 6, 22, 22);
  }
  if (assets.principalSig) {
    doc.addImage(assets.principalSig, getImageFormat(assets.principalSig), 54, sigY + 8, 36, 16);
  }
  if (assets.chairmanSig) {
    doc.addImage(assets.chairmanSig, getImageFormat(assets.chairmanSig), w - 90, sigY + 8, 36, 16);
  }

  doc.setFont('helvetica', 'bold');
  doc.text(settings.principalName || 'Drs. Nyoman Sudiarta, M.Pd.', 72, sigY + 28, { align: 'center' });
  doc.text(settings.chairmanName || 'I Ketut Darma Putra, S.Pd., M.Pd.', w - 72, sigY + 28, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(settings.chairmanNip || 'NIP. -', w - 72, sigY + 33, { align: 'center' });
}

async function preloadCertAssets(settings: AppSettings) {
  const [schoolLogo, hutLogo, principalSig, chairmanSig, schoolStamp] = await Promise.all([
    loadImageDataUrl(settings.schoolLogoDataUrl || SCHOOL_LOGO_URL),
    loadImageDataUrl(settings.hutLogoDataUrl || HUT40_LOGO_URL),
    settings.principalSignatureDataUrl ? loadImageDataUrl(settings.principalSignatureDataUrl) : Promise.resolve(null),
    settings.chairmanSignatureDataUrl ? loadImageDataUrl(settings.chairmanSignatureDataUrl) : Promise.resolve(null),
    settings.schoolStampDataUrl ? loadImageDataUrl(settings.schoolStampDataUrl) : Promise.resolve(null),
  ]);
  return { schoolLogo, hutLogo, principalSig, chairmanSig, schoolStamp };
}

export async function exportCertificatePDF(
  settings: AppSettings,
  payload: CertificatePayload
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const assets = await preloadCertAssets(settings);
  await renderCertificatePage(doc, settings, payload, assets);
  doc.save(`Sertifikat-${payload.awardLabel.replace(/\s+/g, '-')}-${payload.winnerName.replace(/\s+/g, '-')}.pdf`);
}

export async function exportBulkCertificatesPDF(
  settings: AppSettings,
  items: CertificatePayload[],
  filename = 'Sertifikat-Massal-HUT40-SMANTEK-2027.pdf'
) {
  if (items.length === 0) return;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const assets = await preloadCertAssets(settings);
  for (let i = 0; i < items.length; i++) {
    if (i > 0) doc.addPage();
    await renderCertificatePage(doc, settings, items[i], assets);
  }
  doc.save(filename);
}

// 13. Poster QR Code (PDF — Single Poster or All-in-One)
export async function exportQrPostersPDF(
  settings: AppSettings,
  posters: Array<{ title: string; subtitle: string; url: string; qrDataUrl: string }>,
  filename = 'Poster-QR-Code-HUT40-SMANTEK-2027.pdf'
) {
  if (posters.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const schoolLogo = await loadImageDataUrl(settings.schoolLogoDataUrl || SCHOOL_LOGO_URL);
  const hutLogo = await loadImageDataUrl(settings.hutLogoDataUrl || HUT40_LOGO_URL);

  for (let i = 0; i < posters.length; i++) {
    if (i > 0) doc.addPage();
    const p = posters[i];

    // Poster framing
    doc.setFillColor(250, 249, 246);
    doc.rect(0, 0, w, h, 'F');
    doc.setFillColor(15, 33, 66);
    doc.rect(0, 0, w, 46, 'F');
    doc.setFillColor(123, 17, 36);
    doc.rect(0, 46, w, 4, 'F');

    if (schoolLogo) doc.addImage(schoolLogo, getImageFormat(schoolLogo), 16, 10, 24, 24);
    if (hutLogo) doc.addImage(hutLogo, getImageFormat(hutLogo), w - 40, 10, 24, 24);

    doc.setTextColor(222, 179, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text((settings.schoolName || 'SMA NEGERI 1 TEJAKULA').toUpperCase(), w / 2, 19, { align: 'center' });
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.text(`HUT KE-40 TAHUN ${settings.eventYear || '2027'}`, w / 2, 29, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(settings.tagline || 'Sportivitas, Kreativitas, Prestasi, dan Kebersamaan.', w / 2, 37, { align: 'center' });

    // QR card
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(212, 207, 197);
    doc.setLineWidth(0.6);
    doc.roundedRect(30, 72, w - 60, 152, 6, 6, 'FD');

    doc.setTextColor(123, 17, 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('PINDAI UNTUK MEMBUKA HALAMAN RESMI', w / 2, 86, { align: 'center' });

    doc.addImage(p.qrDataUrl, 'PNG', w / 2 - 48, 94, 96, 96);

    doc.setTextColor(15, 33, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(p.title.toUpperCase(), w / 2, 204, { align: 'center', maxWidth: w - 72 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(75, 85, 99);
    doc.text(p.subtitle, w / 2, 214, { align: 'center', maxWidth: w - 72 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(p.url, w / 2, 240, { align: 'center', maxWidth: w - 40 });
    doc.text('Arahkan kamera smartphone ke kode QR di atas untuk mengakses informasi realtime.', w / 2, 252, { align: 'center' });
  }

  doc.save(filename);
}

