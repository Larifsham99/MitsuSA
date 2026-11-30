import { ClipboardPaste, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Dialog, TextAreaField } from '@/components/ui';
import { WhatsAppComposer } from '@/features/whatsapp/WhatsAppComposer';
import { extractPayload } from './formLink';

/** From the customer list: send the form to a new contact, or paste a form message received on WhatsApp. */
export function FormToolsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [composer, setComposer] = useState(false);
  useEffect(() => { if (open) { setText(''); setError(undefined); } }, [open]);

  return (
    <>
      <Dialog open={open && !composer} onClose={onClose} title="Borang pelanggan">
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm text-slate-600">Hantar pautan borang kepada pelanggan. Bila mereka tekan "Hantar", maklumat sampai ke WhatsApp anda dan boleh disimpan dengan satu ketikan.</p>
            <Button block icon={<Send className="size-4" />} onClick={() => setComposer(true)}>Hantar borang kepada pelanggan</Button>
          </div>
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <TextAreaField label="Tampal mesej borang yang diterima" rows={4} value={text} onChange={(e) => { setText(e.target.value); setError(undefined); }}
              hint="Jika pautan dalam WhatsApp tidak membuka MitsuSA, salin keseluruhan mesej dan tampal di sini." error={error} />
            <Button variant="secondary" block icon={<ClipboardPaste className="size-4" />} disabled={!text.trim()} onClick={() => {
              const d = extractPayload(text);
              if (!d) return setError('Tiada pautan borang MitsuSA dalam teks ini');
              onClose();
              navigate(`/terima?d=${d}`);
            }}>Baca borang</Button>
          </div>
        </div>
      </Dialog>
      <WhatsAppComposer open={composer} onClose={() => { setComposer(false); onClose(); }} defaultTemplateName="Borang maklumat pelanggan" />
    </>
  );
}
