// numbers.js
// GET -> return numbers array
// POST { action: 'draw' } -> draw next number (admin)
const FIREBASE_DB_URL = process.env.FIREBASE_DB_URL || '';
const FIREBASE_AUTH = process.env.FIREBASE_AUTH || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

function fbUrl(path='') {
  const base = FIREBASE_DB_URL.replace(/\/$/, '');
  return `${base}/${path}.json${FIREBASE_AUTH||''}`;
}
async function getNumbers(){
  const r = await fetch(fbUrl('numbers'));
  if(!r.ok) return [];
  const j = await r.json();
  // firebase returns { key1: number, ... } if array not used; we expect array saved as []
  if(!j) return [];
  if(Array.isArray(j)) return j;
  // if object, convert to array values
  return Object.values(j);
}
async function setNumbers(arr){
  return await fetch(fbUrl('numbers'), { method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(arr) });
}

module.exports = async (req, res) => {
  try {
    if(req.method === 'GET') {
      const numbers = await getNumbers();
      return res.status(200).json({ numbers });
    }

    if(req.method === 'POST') {
      const { action, adminPassword } = req.body || {};
      if(action !== 'draw' && action !== 'reset') return res.status(400).json({ message: 'Invalid action' });

      // simple admin check
      if(ADMIN_PASSWORD && adminPassword !== ADMIN_PASSWORD) return res.status(403).json({ message: 'Invalid admin password' });

      if(action === 'reset') {
        await setNumbers([]);
        return res.status(200).json({ message: 'Numbers reset' });
      }

      // draw next random number 1..75 not already called
      const numbers = await getNumbers();
      const pool = [];
      for(let i=1;i<=75;i++) if(!numbers.includes(i)) pool.push(i);
      if(pool.length === 0) return res.status(400).json({ message: 'All numbers drawn' });
      const pick = pool[Math.floor(Math.random()*pool.length)];
      numbers.push(pick);
      await setNumbers(numbers);

      // write last called number separately for quicker reads
      await fetch(fbUrl('lastCalledNumber'), { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(pick) });

      return res.status(200).json({ number: pick, numbers });
    }

    res.status(405).json({ message: 'Method not allowed' });
  } catch(err) {
    console.error(err);
    res.status(500).json({ message: err.message || 'server error' });
  }
};
