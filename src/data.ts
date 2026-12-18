export function createData(size = 40) {
  if (!Number.isInteger(size) || size < 10 || size > 100) throw new Error('La taille doit être comprise entre 10 et 100');
  const products = Array.from({ length: size }, (_, i) => {
    const id = 'P' + String(i + 1).padStart(3, '0');
    const stock = 20 + (i * 17 % 71);
    return { id, name: 'Produit ' + (i + 1), stock, demand: stock + (i * 37 % 91) - 24 };
  });
  const offers = products.flatMap((p, i) => [0, 1, 2].map(j => ({
    productId: p.id, supplierId: 'S' + (j + 1),
    quantity: 10 + ((i * 13 + j * 29) % 100),
    unitPrice: 100 + ((i * 19 + j * 31) % 250), // integer cents
  })));
  return { products, offers };
}
export type Data = ReturnType<typeof createData>;
