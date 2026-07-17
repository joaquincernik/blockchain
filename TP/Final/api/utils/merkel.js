import { ethers } from "ethers";

function hashPair(a, b) {
  const min = a < b ? a : b;
  const max = a < b ? b : a;
  return ethers.keccak256(min + max.slice(2));
}

export function createMerkleTreeManual(rawLeaves) {
  const leaves = rawLeaves.map((l) => l.toLowerCase()).sort();
  const n = leaves.length;
  const proofs = {};
  for (const leaf of leaves) { //para cada hoja creo una prueba
    proofs[leaf] = [];
  }

  if (n === 1) { //chequeo por lasw dudas para que no se rompa en la siguiente linea
    return { proposalId: leaves[0], proof: proofs };
  }

  //el tamano del arbol total va a ser de 2n-1
  //por las dudas se rellena con null porque por ahi los map y eso hacen bochinche
  const tree = new Array(2 * n - 1).fill(null);

  // Hojas al fondo del árbol en orden inverso
  for (let i = 0; i < n; i++) {
    tree[2 * n - 2 - i] = leaves[i];
  }

  // Nodos internos de abajo hacia arriba
  for (let i = n - 2; i >= 0; i--) {
    tree[i] = hashPair(tree[2 * i + 1], tree[2 * i + 2]);
  }

  // Pruebas de Merkle caminando desde cada hoja hacia la raíz
  for (let leafIdx = 0; leafIdx < n; leafIdx++) {
    let pos = 2 * n - 2 - leafIdx;
    while (pos > 0) { //raiz, inidice = 0
      const siblingIdx = pos % 2 === 0 ? pos - 1 : pos + 1; //encontramos al hermano,
      //hijos izquierdos quedan en indices impares, hermano derecho esta en pos + 1
      //hijos derechos siempre quedan en índices pares, Su hermano izquierdo está en pos - 1
      proofs[leaves[leafIdx]].push(tree[siblingIdx]); //guardamos el hash de su hermano
      pos = Math.floor((pos - 1) / 2); //pasamos de nodo hijo a su nodo padre
    }
  }

  return { proposalId: tree[0], proof: proofs };
}

export function verifyMerkleProofManual(proof, root, leaf) {
  let current = leaf.toLowerCase();
  const targetRoot = root.toLowerCase();

  for (const sibling of proof) {
    const s = sibling.toLowerCase();

    // Ordenamiento de parejas idéntico al del contrato inteligente
    const min = current < s ? current : s;
    const max = current < s ? s : current;

    // Recomputar el hash del nodo padre en este nivel
    current = ethers.keccak256(min + max.slice(2));
  }

  // Si el camino nos llevó exactamente al hash raíz, la prueba es válida
  return current === targetRoot;
}