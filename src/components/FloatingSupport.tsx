import { useState, useEffect } from 'react';
import { MessageCircle } from 'lucide-react';
import { onSupportLink } from '@/lib/firebaseService';

const FloatingSupport = () => {
  const [supportLink, setSupportLink] = useState('https://t.me/BXBETSupport');

  useEffect(() => {
    const unsub = onSupportLink((link) => {
      if (link) setSupportLink(link);
    });
    return () => unsub();
  }, []);

  return (
    <a
      href={supportLink}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-24 right-4 z-50 w-14 h-14 rounded-full gradient-gold flex items-center justify-center glow-gold animate-pulse-gold shadow-lg"
      aria-label="Contact Support"
    >
      <MessageCircle className="h-6 w-6 text-primary-foreground" />
    </a>
  );
};

export default FloatingSupport;
