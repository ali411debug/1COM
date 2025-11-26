import React, { useState } from 'react';
import LoginDocs from './components/LoginDocs.jsx';
import HomeMode from './components/HomeMode.jsx';
import LocationForm from './components/LocationForm.jsx';
import Results from './components/Results.jsx';
import Notifications from './components/Notifications.jsx';

export default function App() {
  const [uid, setUid] = useState(null);
  const [step, setStep] = useState('login');
  const [mode, setMode] = useState(null);
  const [location, setLocation] = useState(null);

  return (
    <div style={{ fontFamily: 'system-ui', maxWidth: 900, margin: '0 auto', padding: 16 }}>
      <h2>PG & Home Rentals</h2>
      {step === 'login' && <LoginDocs onLoggedIn={(u) => { setUid(u); setStep('choose'); }} />}
      {uid && <Notifications uid={uid} />}
      {step === 'choose' && <HomeMode onChooseMode={(m) => { setMode(m); setStep('location'); }} />}
      {step === 'location' && <LocationForm onSubmit={(loc) => { setLocation(loc); setStep('results'); }} />}
      {step === 'results' && <Results uid={uid} mode={mode} location={location} />}
    </div>
  );
}