import express from "express";
import fs from "node:fs";
import { ethers, zeroPadValue } from "ethers";
import path from "node:path";
import readline from "node:readline";
import swaggerUi from "swagger-ui-express";
import YAML from "yamljs";

const app = express();
app.use(express.json());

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
app.get("/stamped/:hash", async (req, res) => {
  try {
    const hash = req.params.hash.startsWith("0x")
      ? req.params.hash
      : `0x${req.params.hash}`;

    if (!ethers.isHexString(hash)) {
      return res.status(400).json({ message: "Hash inválido." });
    }

    const bytes = ethers.getBytes(hash);
    if (bytes.length !== 32) {
      return res.status(400).json({
        message: "Hash inválido. Debe ser de 32 bytes.",
      });
    }

    const result = await blockchain.contract.stamped(hash);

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
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.post("/stamp", async (req, res) => {
  try {
    
  } catch (error) {
    res.status(400).json({ message: error.message });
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
    blockchain.contract = contract;

    console.log("Conectado exitosamente con el contrato\n");

    console.log(`API REST corriendo en http://localhost:${PORT} ...`);
    console.log(
      `Explorador interactivo listo en http://localhost:${PORT}/api-docs ...`,
    );
  } catch (error) {
    console.error(error);
  }
});

// --------------------------------- Funciones utiles  ---------------------------------------------------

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
  const password = await askPassword("Ingrese contraseña: ");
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
