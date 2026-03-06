const express = require('express');
const multer = require('multer');
const multerS3 = require('multer-s3');
const { S3Client } = require('@aws-sdk/client-s3');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = 80;

// CONFIGURACIÓN DE AWS
// Nota: En EC2 con LabRole no necesitas accessKeyId ni secretAccessKey
const REGION = "us-east-1"; 
const BUCKET_NAME = "REEMPLAZA_CON_TU_NOMBRE_DE_BUCKET";

const s3 = new S3Client({ region: REGION });
const ddbClient = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(ddbClient);

// Configuración de Middleware
app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Configuración de Multer para subir a S3
const upload = multer({
  storage: multerS3({
    s3: s3,
    bucket: BUCKET_NAME,
    acl: 'public-read', // Permite que la imagen sea vista por URL
    metadata: (req, file, cb) => {
      cb(null, { fieldName: file.fieldname });
    },
    key: (req, file, cb) => {
      // Nombre único para el archivo en S3
      const fileName = Date.now().toString() + "-" + file.originalname;
      cb(null, fileName);
    }
  })
});

// RUTA PRINCIPAL: Muestra el formulario y la lista de equipos
app.get('/', async (req, res) => {
  try {
    const params = { TableName: 'Equipos' };
    const data = await docClient.send(new ScanCommand(params));
    res.render('index', { equipos: data.Items || [] });
  } catch (err) {
    console.error(err);
    res.status(500).send("Error al obtener datos de DynamoDB");
  }
});

// RUTA POST: Recibe el formulario, sube a S3 y guarda en DynamoDB
app.post('/registrar', upload.single('imagen'), async (req, res) => {
  const { nombre, categoria, descripcion } = req.body;
  
  // Validar si se subió el archivo
  if (!req.file) {
    return res.status(400).send("No se subió ninguna imagen.");
  }

  const nuevoEquipo = {
    id: uuidv4(),
    nombre,
    categoria,
    descripcion,
    fotoUrl: req.file.location, // URL pública que genera S3
    fechaRegistro: new Date().toISOString()
  };

  try {
    const params = {
      TableName: 'Equipos',
      Item: nuevoEquipo
    };
    await docClient.send(new PutCommand(params));
    res.redirect('/');
  } catch (err) {
    console.error(err);
    res.status(500).send("Error al guardar en DynamoDB");
  }
});

app.listen(PORT, () => {
  console.log(`Servidor de Inventario corriendo en http://localhost:${PORT}`);
});