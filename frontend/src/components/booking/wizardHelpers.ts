export interface SessionBandTag {
  label: string;
  serial: string;
  watermark: number;
}

export const getSessionBandTag = (name: string): SessionBandTag => {
  const n = (name || '').toUpperCase();
  if (n.includes('SESSION A')) {
    return {
      label: 'AC/DC // CUSTOM TUBE STACK',
      serial: 'SN-0826-A',
      watermark: require('../../../assets/band6.jpg'),
    };
  }
  if (n.includes('SESSION B')) {
    return {
      label: 'THE BEATLES // ABBEY ROAD',
      serial: 'SN-1969-B',
      watermark: require('../../../assets/sebs_clean.png'),
    };
  }
  if (n.includes('JAM SESSION')) {
    return {
      label: 'ARENA ROCK // LIVE ENSEMBLE',
      serial: 'SN-9021-JAM',
      watermark: require('../../../assets/band4.jpg'),
    };
  }
  if (n.includes('RECORDING')) {
    return {
      label: 'METALLICA // RIDE THE LIGHTNING',
      serial: 'SN-1984-REC',
      watermark: require('../../../assets/band3.jpg'),
    };
  }
  return {
    label: 'BACKSTAGE // SETLIST LOUNGE',
    serial: 'SN-2026-MTG',
    watermark: require('../../../assets/band2.jpg'),
  };
};

export interface FreqColorMeta {
  bg: string;
  border: string;
  text: string;
}

export const getFreqColor = (band?: string): FreqColorMeta => {
  const b = (band || '').toUpperCase();
  if (b.includes('LOW-MID') || b.includes('MID-LOW')) {
    return { bg: '#B83232', border: '#B83232', text: '#121212' };
  }
  if (b.includes('LOW') || b.includes('SUB') || b.includes('BASS')) {
    return { bg: '#B83232', border: '#B83232', text: '#121212' };
  }
  if (b.includes('HI') || b.includes('TREBLE')) {
    return { bg: '#B83232', border: '#B83232', text: '#121212' };
  }
  return { bg: '#B83232', border: '#B83232', text: '#121212' };
};
