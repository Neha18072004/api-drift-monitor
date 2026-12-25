import express from 'express';

const PORT = process.env.PORT || 4100;

const originalProducts = [
  { id: 1, name: 'Notebook', price: 120, inStock: true, category: { id: 10, name: 'Stationery' } },
  { id: 2, name: 'Water bottle', price: 450, inStock: false, category: { id: 20, name: 'Kitchen' } },
];

const productsByMode = {
  original: () => originalProducts,
  safe: () => originalProducts.map((product) => ({ ...product, rating: 4.5 })),
  breaking: () =>
    originalProducts.map(({ id, price, ...rest }) => ({ id: String(id), cost: price, ...rest })),
};
const modes = [...Object.keys(productsByMode), 'error'];

let currentMode = 'original';

const app = express();

app.get('/products', (req, res) => {
  if (currentMode === 'error') {
    return res.status(500).json({ message: 'Simulated failure' });
  }
  res.json({ products: productsByMode[currentMode]() });
});

app.post('/mode/:mode', (req, res) => {
  if (!modes.includes(req.params.mode)) {
    return res.status(400).json({ message: `Mode must be one of: ${modes.join(', ')}` });
  }
  currentMode = req.params.mode;
  res.json({ mode: currentMode });
});

app.listen(PORT, (err) => {
  if (err) throw err;
  console.log(`Demo API on http://localhost:${PORT}/products (mode: ${currentMode})`);
});
