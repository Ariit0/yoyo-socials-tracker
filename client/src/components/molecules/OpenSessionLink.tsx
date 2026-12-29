import React, { useState } from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Input from '../atoms/Input';
import Typography from '../atoms/Typography';

export interface OpenSessionLinkProps {
  onOpen: (link: string) => void;
}

/** Lets a player open their session in the installed app by pasting its link. */
const OpenSessionLink: React.FC<OpenSessionLinkProps> = ({ onOpen }) => {
  const [link, setLink] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onOpen(link);
  };

  return (
    <Box style={{ width: '100%', maxWidth: '360px', marginBottom: '2.5rem' }}>
      <Typography variant="h2" spacing="sm" style={{ textAlign: 'center' }}>
        Playing?
      </Typography>
      <Typography spacing="sm" style={{ textAlign: 'center', fontSize: '0.875rem' }}>
        Paste your session link. If you've already registered, use your private link.
      </Typography>
      <form className="auth-form auth-form--page" onSubmit={handleSubmit}>
        <div className="auth-form__field">
          <Input value={link} onChange={setLink} placeholder="Session link" autoComplete="off" required />
        </div>
        <div className="auth-form__actions">
          <Button variant="primary" type="submit">
            Open session
          </Button>
        </div>
      </form>
    </Box>
  );
};

export default OpenSessionLink;
