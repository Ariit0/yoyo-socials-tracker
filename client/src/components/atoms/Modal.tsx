import React from 'react';
import Button from './Button';
import Typography from './Typography';

export interface ModalProps {
  title?: string;
  onClose?: () => void;
  children: React.ReactNode;
  className?: string;
}

const Modal: React.FC<ModalProps> = ({ title, onClose, children, className = '' }) => {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className={`modal-content ${className}`.trim()} onClick={(e) => e.stopPropagation()}>
        {title && (
          <div className="modal-header">
            <Typography variant="h3">{title}</Typography>
            {onClose && (
              <Button variant="icon" onClick={onClose} aria-label="Close">
                &times;
              </Button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
};

export default Modal;
