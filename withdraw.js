// withdraw.js
// POST { playerId, amount } -> records a withdraw request to Firebase
const FIREBASE_DB_URL = process.env.FIREBASE_DB_URL || '';
const FIREBASE_AUTH = process.env.FIREBASE_AUTH || '';

function fbUrl(path='') {
  const base = FIREBASE_DB_URL.replace(/\/$/, '');
  return `${base}/${path}.json${FIREBASE_AUTH||''}`;
}

module.exports = async (req, res) => {
  if(req.method !== 'POST') return res.status(405).json({ message: 'Method not allowed' });
  try {
    const { playerId, amount } = req.body || {};
    if(!playerId || !amount) return res.status(400).json({ message: 'Missing fields' });
    // record withdraw request
    const reqObj = { playerId, amount: Number(amount), time: Date.now(), status: 'pending' };
    const r = await fetch(fbUrl('withdraws'), { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(reqObj) });
    if(!r.ok) throw new Error('Failed to push withdraw');
    return res.status(200).json({ message: 'withdraw request recorded' });
  } catch(err){
    console.error(err);
    res.status(500).json({ message: err.message || 'server error' });
  }
};
