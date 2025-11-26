import React, { useRef, useState } from 'react';

export default function LoginDocs({ onLoggedIn }) {
  const [uid, setUid] = useState('');
  const [status, setStatus] = useState('');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);}

  const [aadhaar, setAadhaar] = useState(null);
  const [certificate, setCertificate] = useState(null);
  const [passportPhoto, setPassportPhoto] = useState(null);
  const [pan, setPan] = useState(null);

  const uploadDocs = async () => {
    const form = new FormData();
    form.append('aadhaar', aadhaar);
    form.append ('certificate', certificate);
    form.append('passportphoto',passportphoto);
    form.append('pan', pan);
    form.append('uid', uid);
    setStatus('Uploading documents...');}
    try {
        const response = await fetch('http://localhost;5000/upload-docs',{})
    }