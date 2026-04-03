import { useState, useEffect } from 'react';
import { X, Megaphone } from 'lucide-react';
import { Button } from '@/components/ui/button';

const AnnouncementPopup = () => {
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const announcement = localStorage.getItem('bxbet_announcement');
    if (announcement) {
      const data = JSON.parse(announcement);
      if (data.enabled && data.message) {
        const dismissed = sessionStorage.getItem('bxbet_announcement_dismissed');
        if (!dismissed) {
          setMessage(data.message);
          setShow(true);
        }
      }
    }
  }, []);

  const handleClose = () => {
    setShow(false);
    sessionStorage.setItem('bxbet_announcement_dismissed', 'true');
  };

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 px-6 animate-slide-up">
      <div className="bg-surface-2 rounded-2xl p-6 max-w-sm w-full border border-border relative">
        <button onClick={handleClose} className="absolute top-3 right-3 text-muted-foreground hover:text-foreground">
          <X className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 mb-4">
          <Megaphone className="h-5 w-5 text-gold" />
          <h3 className="font-display text-sm font-bold gradient-gold-text">Announcement</h3>
        </div>
        <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{message}</p>
        <Button variant="gold" className="w-full mt-4" onClick={handleClose}>
          OK, Got it!
        </Button>
      </div>
    </div>
  );
};

export default AnnouncementPopup;
