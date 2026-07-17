/**
 * Utilidades de resolución ENS para la API.
 *
 * Proporciona funciones para:
 *   - resolveName(name)       → resuelve "alice.cfp" a dirección
 *   - reverseResolve(address) → resuelve dirección a nombre ENS
 *   - isNameRegistered(name)  → verifica si un nombre está registrado
 *   - verifyNameOwnership(name, address) → verifica que un nombre resuelva a una dirección
 */

import { ethers } from "ethers";

let registryContract = null;
let resolverContract = null;

/**
 * Inicializa las conexiones a los contratos ENS.
 * @param {ethers.Provider} provider - Provider compartido desde api.js
 * @param {string} registryAddress - dirección del ENSRegistry
 * @param {Array} registryAbi - ABI del ENSRegistry
 * @param {string} resolverAddress - dirección del PublicResolver
 * @param {Array} resolverAbi - ABI del PublicResolver
 */
export function initENS(provider, registryAddress, registryAbi, resolverAddress, resolverAbi) {
  registryContract = new ethers.Contract(registryAddress, registryAbi, provider);
  resolverContract = new ethers.Contract(resolverAddress, resolverAbi, provider);
  console.log(`ENS inicializado: registry=${registryAddress}, resolver=${resolverAddress}`);
}

/**
 * Resuelve un nombre ENS completo a una dirección Ethereum.
 * @param {string} name - Nombre completo, ej: "alice.cfp", "alice.usuarios.cfp"
 * @returns {string|null} Dirección o null si no está registrado
 */
export async function resolveName(name) {
  if (!registryContract || !resolverContract) return null;
  try {
    const node = ethers.namehash(name);
    const resolverAddr = await registryContract.resolver(node);
    if (resolverAddr === ethers.ZeroAddress) return null;
    const addr = await resolverContract.addr(node);
    if (addr === ethers.ZeroAddress) return null;
    return addr;
  } catch {
    return null;
  }
}

/**
 * Resolución inversa: dado una dirección, retorna su nombre ENS primario.
 * Verifica también la resolución directa para evitar imposturas.
 * @param {string} address - Dirección Ethereum
 * @returns {string|null} Nombre ENS o null si no tiene nombre configurado
 */
export async function reverseResolve(address) {
  if (!registryContract || !resolverContract) return null;
  try {
    const reverseNode = ethers.namehash(
      address.slice(2).toLowerCase() + ".addr.reverse",
    );
    const resolverAddr = await registryContract.resolver(reverseNode);
    if (resolverAddr === ethers.ZeroAddress) return null;

    const name = await resolverContract.name(reverseNode);
    if (!name || name === "") return null;

    const directAddr = await resolveName(name);
    if (directAddr && directAddr.toLowerCase() === address.toLowerCase()) {
      return name;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Verifica si un nombre ENS está registrado (tiene propietario en el registry).
 * @param {string} name - Nombre completo
 * @returns {boolean}
 */
export async function isNameRegistered(name) {
  if (!registryContract) return false;
  try {
    const node = ethers.namehash(name);
    return await registryContract.recordExists(node);
  } catch {
    return false;
  }
}

/**
 * Verifica que un nombre ENS resuelva a una dirección específica.
 * @param {string} name - Nombre completo
 * @param {string} expectedAddress - Dirección esperada
 * @returns {boolean}
 */
export async function verifyNameOwnership(name, expectedAddress) {
  const resolved = await resolveName(name);
  if (!resolved) return false;
  return resolved.toLowerCase() === expectedAddress.toLowerCase();
}

/**
 * Resuelve múltiples direcciones a sus nombres ENS.
 * @param {string[]} addresses
 * @returns {Map<string, string>} Mapa de address → ensName (o null si no tiene nombre)
 */
export async function batchReverseResolve(addresses) {
  const results = new Map();
  const unique = [...new Set(addresses.map((a) => a.toLowerCase()))];

  await Promise.allSettled(
    unique.map(async (addr) => {
      const name = await reverseResolve(addr);
      results.set(addr, name || null);
    }),
  );

  return results;
}

/**
 * Retorna la dirección del registry ENS (para endpoints de configuración).
 */
export function getRegistryAddress() {
  return registryContract?.target || null;
}

/**
 * Retorna la dirección del resolver ENS.
 */
export function getResolverAddress() {
  return resolverContract?.target || null;
}
