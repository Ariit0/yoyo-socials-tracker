import React from 'react';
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
            <Typography variant="h2">{title}</Typography>
            {onClose && (
              <button className="modal-close" onClick={onClose} aria-label="Close">
                &times;
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
};

export default Modal;
