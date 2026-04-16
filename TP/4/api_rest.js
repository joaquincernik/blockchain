import express from "express";
import fs from "node:fs";
import { ethers, zeroPadValue } from "ethers";
import path from "node:path";
import readline from "node:readline";
import swaggerUi from "swagger-ui-express";
import YAML from "yamljs";
import cors from "cors"

const app = express();
app.use(cors())
app.use(express.json());
//middleware para ver si se parseo bien
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ message: "JSON inválido" });
  }
  next(err);
});

// --------- swagger ------------
const swaggerDocument = YAML.load("./openapi.yaml");
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));
//--------------------------------------

// los defini al iniciarse, para usarse en los otros metodos tengo que usar este objeto global
const blockchain = {
  wallet: null,
  provider: null,
  contract: null,
};

const runtimeConfig = {
  passwordFilePath: process.argv[2] ? path.resolve(process.argv[2]) : null,
};
app.get("/stamped/:hash", async (req, res) => {
  const hash = checkHash(req.params.hash);
  if (hash == 1)
    //hash mal formado
    return res.status(400).json({
      message: "Hash invalido",
    });

  const result = await blockchain.contract.stamped(hash); //llamada al contrato
  const signer = result.signer;
  const blockNumber = Number(result.blockNumber);

  //hash no encontrado
  if (blockNumber == 0 && signer == 0) {
    return res.status(404).json({
      message: "El hash no ha sido registrado",
    });
  }

  //hash encontrado
  return res.status(200).json({
    signer,
    blockNumber,
  });
});

app.post("/stamp", async (req, res) => {
  //check de la cabecera
  if (!req.is("application/json"))
    return res
      .status(400)
      .json({ message: "Content-Type debe ser application/json" });

  //check del hash
  const hash = checkHash(req.body.hash);
  if (hash == 1)
    //hash mal formado
    return res.status(400).json({
      message: "Hash invalido",
    });

  let signature = null;
  if (req.body.signature !== undefined)
    signature = checkSignature(req.body.signature, hash);
  if (signature == 1)
    //esto devuelve si esta mal formada
    return res.status(400).json({ message: "Signature invalida" });

  //check si esta firmado el hash
  const resultHashSigned = await blockchain.contract.stamped(hash); //llamada al contrato
  const signer = resultHashSigned.signer;
  const blockNumber = Number(resultHashSigned.blockNumber);

  //hash  encontrado
  if (blockNumber !== 0 && signer !== 0) {
    return res.status(403).json({
      message: "El hash ha sido registrado",
      signer,
      blockNumber,
    });
  }

  try {
    if (signature == null) {
      const tx = await blockchain.contract.stamp(hash);
      const receipt = await tx.wait();
      if (receipt.status === 1) {
        const blockNumber = Number(receipt.blockNumber);
        return res.status(201).json({
          transaction: receipt.hash,
          blockNumber,
        });
      } else {
        return res.status(500).json(receipt);
      }
    } else {
      const tx = await blockchain.contract.stampSigned(hash, signature);
      const receipt = await tx.wait();
      if (receipt.status === 1) {
        const blockNumber = Number(receipt.blockNumber);
        return res.status(201).json({
          transaction: receipt.hash,
          blockNumber,
        });
      } else {
        return res.status(500).json(receipt);
      }
    }
  } catch (error) {
    return res.status(500).json(error);
  }
});

const PORT = 5000;
app.listen(PORT, async () => {
  try {
    const DEFAULT_WEB3_URI = "~/blockchain-iua/bfatest/node/geth.ipc";
    const DEFAULT_PRIV = "~/.ethereum/keystore";

    const directorioPrivKey = expandHome(DEFAULT_PRIV);
    const oldestAccount = getOldestAccount(directorioPrivKey); //aca ya tengo la file

    //me conecto al nodo
    const pathSocket = expandHome(DEFAULT_WEB3_URI);
    const provider = new ethers.IpcSocketProvider(pathSocket);
    blockchain.provider = provider;

    const keystorePath = path.join(directorioPrivKey, oldestAccount);
    const wallet = await getWalletFromKeystore(provider, keystorePath); //hasta ya estamos conectados
    blockchain.wallet = wallet;
    console.log("Conectado exitosamente con la wallet");

    //vemos los contratos ahora
    const contractConfig = JSON.parse(fs.readFileSync("Stamper.json", "utf8"));
    const contractAddress = contractConfig.networks["55555000000"].address;
    const contractAbi = contractConfig.abi;
    const contract = new ethers.Contract(
      contractAddress,
      contractAbi,
      provider,
    );

    const contractSigned = contract.connect(wallet);
    blockchain.contract = contractSigned;

    console.log("Conectado exitosamente con el contrato\n");

    console.log(`API REST corriendo en http://localhost:${PORT} ...`);
    console.log(
      `API swagger corriendo en http://localhost:${PORT}/api-docs ...`,
    );
  } catch (error) {
    console.error(error);
  }
});

// --------------------------------- Funciones utiles  ---------------------------------------------------

function checkHash(hashInicial) {
  try {
    if (hashInicial == undefined) return 1;
    let hash = hashInicial.startsWith("0x") ? hashInicial : `0x${hashInicial}`;

    if (!ethers.isHexString(hash)) {
      return 1;
    }

    const bytes = ethers.getBytes(hash);
    if (bytes.length !== 32) {
      return 1;
    }
    return hash;
  } catch (error) {
    return 1;
  }
}

function checkSignature(signInicial, hash) {
  try {
    let signature = signInicial.startsWith("0x")
      ? signInicial
      : `0x${signInicial}`;
    if (!ethers.isHexString(signature)) return 1;
    const bytes = ethers.getBytes(signature);
    if (bytes.length !== 65) return 1;

    //aca es una prueba si el signature se correspone con el hash
    const message = ethers.getBytes(hash);
    const recovered = ethers.verifyMessage(message, signature);
    return signature;
  } catch (error) {
    return 1;
  }
}

function getOldestAccount(directorio) {
  try {
    // Lista los archivos en el directorio
    const files = fs.readdirSync(directorio);

    // Filtra solo archivos y ordena alfabéticamente
    const sortedFiles = files
      .filter((file) => fs.statSync(path.join(directorio, file)).isFile())
      .sort(); // Orden lexicográfico ascendente

    // El primero es el más antiguo
    console.log("Keystore mas antiguo a utilizar: " + sortedFiles);
    if (sortedFiles.length > 0) {
      return sortedFiles[0];
    } else {
      return null; // No hay archivos
    }
  } catch (error) {
    throw new Error(error);
  }
}

async function getWalletFromKeystore(provider, keystoreFilePath) {
  const password = await getWalletPassword();
  const encryptedJson = fs.readFileSync(keystoreFilePath, "utf8"); //aca ya lei el archivo que tiene la privkey

  try {
    const wallet = await ethers.Wallet.fromEncryptedJson(
      encryptedJson,
      password,
    );
    return wallet.connect(provider);
  } catch (error) {
    throw new Error(error);
  }
}

async function getWalletPassword() {
  if (!runtimeConfig.passwordFilePath) {
    return askPassword("Ingrese contraseña: ");
  }

  try {
    return fs.readFileSync(runtimeConfig.passwordFilePath, "utf8").trim();
  } catch (error) {
    throw new Error(
      `No se pudo leer el archivo de contraseña: ${runtimeConfig.passwordFilePath}`,
    );
  }
}

async function askPassword(promptText = "Ingrese contraseña: ") {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  });

  return new Promise((resolve) => {
    const onDataHandler = (char) => {
      char = String(char);
      switch (char) {
        case "\n":
        case "\r":
        case "\u0004":
          process.stdin.removeListener("data", onDataHandler);
          break;
        default:
          readline.cursorTo(process.stdout, 0);
          process.stdout.write(promptText + "*".repeat(rl.line.length));
          break;
      }
    };

    process.stdin.on("data", onDataHandler);
    rl.question(promptText, (value) => {
      rl.history = rl.history.slice(1);
      rl.close();
      process.stdout.write("\n");
      resolve(value);
    });
  });
}

function expandHome(p) {
  if (!p) return p;
  if (p === "~") return process.env.HOME || p;
  if (p.startsWith("~/")) return path.join(process.env.HOME || "", p.slice(2));
  return p;
}
//extraccion de la primera cuenta
/*const encryptedJson = await fs.readFile("UTC--...a45f2e9", "utf8");
const wallet = await ethers.Wallet.fromEncryptedJson(encryptedJson, password);

const provider = new ethers.JsonRpcProvider("http://localhost:8545")
const config = JSON.parse(fs.readFileSync("Stamper.json", "utf8"));
const contractAddress = config.networks["55555000000"].address;
const contractAbi = config.abi;
const contract = new ethers.Contract(contractAddress, contractAbi, provider);

*/
