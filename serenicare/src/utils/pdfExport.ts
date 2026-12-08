import type { Appointment, EmergencyContact, Medication, Senior } from '../types/database';

export async function exportSeniorPdf(params: {
  senior: Senior;
  medications: Medication[];
  appointments: Appointment[];
  contacts: EmergencyContact[];
  familyName: string;
}) {
  const { jsPDF } = await import('jspdf');
  const { senior, medications, appointments, contacts, familyName } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 20;

  const addLine = (text: string, size = 10, bold = false, color: [number, number, number] = [30, 41, 59]) => {
    if (y > 272) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const wrapped = doc.splitTextToSize(text, 170);
    doc.text(wrapped, 20, y);
    y += wrapped.length * (size * 0.45) + 2.5;
  };

  addLine('SereniCare — Fiche médicale de synthèse', 16, true, [59, 130, 246]);
  addLine(`Famille : ${familyName} · Exporté le ${new Date().toLocaleDateString('fr-FR')}`, 9, false, [100, 116, 139]);
  y += 4;

  addLine(`${senior.first_name} ${senior.last_name}`, 14, true);
  addLine(`Date de naissance : ${senior.birth_date || 'Non renseignée'}`);
  addLine(`Groupe sanguin : ${senior.blood_type || 'Non renseigné'}`);
  addLine(`Allergies : ${senior.allergies || 'Aucune allergie signalée'}`);
  addLine(`Informations médicales : ${senior.medical_info || 'Aucune note complémentaire'}`);
  y += 4;

  addLine('Traitements en cours', 12, true, [15, 23, 42]);
  if (medications.length === 0) {
    addLine('Aucun médicament enregistré.');
  } else {
    medications.forEach((m) => {
      addLine(`• ${m.name} (${m.dosage}) — ${m.time} · ${m.frequency}${m.notes ? ` (${m.notes})` : ''}`);
    });
  }
  y += 4;

  addLine('Rendez-vous médicaux', 12, true, [15, 23, 42]);
  if (appointments.length === 0) {
    addLine('Aucun rendez-vous enregistré.');
  } else {
    appointments.forEach((a) => {
      addLine(`• ${a.date} à ${a.time} — ${a.title}${a.location ? ` (${a.location})` : ''}`);
    });
  }
  y += 4;

  addLine("Contacts d'urgence", 12, true, [15, 23, 42]);
  if (contacts.length === 0) {
    addLine("Aucun contact d'urgence enregistré.");
  } else {
    contacts.forEach((c) => {
      addLine(`• ${c.name} (${c.relationship}) — Tél : ${c.phone}${c.email ? ` · ${c.email}` : ''}`);
    });
  }

  doc.save(`SereniCare-${senior.first_name}-${senior.last_name}.pdf`);
}
