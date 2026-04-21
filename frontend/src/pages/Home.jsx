import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { HardHat, Ruler, BarChart3, Languages } from 'lucide-react';

const Home = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();

  return (
    <div className="animate-fade-in" style={{ textAlign: 'center', paddingTop: '4rem' }}>
      <h1 style={{ fontSize: '3.5rem', marginBottom: '1.5rem' }}>
        <span className="gradient-text">{t('app_title')}</span>
      </h1>
      <p style={{ fontSize: '1.25rem', color: 'var(--text-muted)', marginBottom: '3rem', maxWidth: '700px', margin: '0 auto 3rem auto' }}>
        {t('app_subtitle')}
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '2rem', marginBottom: '4rem' }}>
        <FeatureCard 
          icon={<HardHat size={32} color="var(--primary)" />}
          title="Smart Analysis"
          desc="Upload your house plan and let AI identify rooms and layouts automatically."
        />
        <FeatureCard 
          icon={<Ruler size={32} color="var(--primary)" />}
          title="Accurate Quantities"
          desc="Calculate cement, sand, metal, and iron requirements using Sri Lankan ratios."
        />
        <FeatureCard 
          icon={<BarChart3 size={32} color="var(--primary)" />}
          title="Live Costing"
          desc="Get real-time cost estimates based on current market prices in 2025."
        />
        <FeatureCard 
          icon={<Languages size={32} color="var(--primary)" />}
          title="Bilingual"
          desc="Easily switch between English and Sinhala for a comfortable experience."
        />
      </div>

      <button className="btn-primary" style={{ fontSize: '1.2rem', padding: '16px 40px' }} onClick={() => navigate('/estimate')}>
        {t('get_started')}
      </button>
    </div>
  );
};

const FeatureCard = ({ icon, title, desc }) => (
  <div className="glass-card" style={{ padding: '2rem', textAlign: 'left' }}>
    <div style={{ marginBottom: '1rem' }}>{icon}</div>
    <h3 style={{ marginBottom: '0.5rem' }}>{title}</h3>
    <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: '1.5' }}>{desc}</p>
  </div>
);

export default Home;
