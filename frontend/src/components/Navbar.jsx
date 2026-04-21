import React from 'react';
import { useLanguage } from '../context/LanguageContext';

const Navbar = () => {
  const { lang, toggleLanguage, t } = useLanguage();

  return (
    <nav className="glass-card animate-fade-in" style={{
      margin: '1rem',
      padding: '1rem 2rem',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      position: 'sticky',
      top: '1rem',
      zIndex: 1000
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{
          width: '40px',
          height: '40px',
          background: 'var(--primary)',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 'bold',
          color: '#000',
          fontSize: '1.2rem'
        }}>
          S
        </div>
        <h2 style={{ fontSize: '1.2rem', margin: 0 }}>{t('app_title')}</h2>
      </div>

      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
        <button 
          onClick={toggleLanguage}
          className="btn-outline"
          style={{ padding: '8px 16px', fontSize: '0.9rem' }}
        >
          {lang === 'en' ? 'සිංහල' : 'English'}
        </button>
      </div>
    </nav>
  );
};

export default Navbar;
