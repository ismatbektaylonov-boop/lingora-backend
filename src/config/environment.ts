import { mongo } from 'mongoose';

export interface Configuration {
  NODE_ENV: 'development' | 'test' | 'production';
  app: {
    port: number;
    corsOrigins: string[];
    swaggerEnabled: boolean;
  };
  database: {
    uri: string;
    options: {
      dbName: string;
      serverSelectionTimeoutMS: number;
      bufferCommands: boolean;
    };
  };
}

const developmentOrigins = ['http://localhost:3000', 'http://localhost:5173'];

export function validateEnvironment(env: NodeJS.ProcessEnv): Configuration {
  const nodeEnv = env.NODE_ENV ?? 'development';
  if (
    nodeEnv !== 'development' &&
    nodeEnv !== 'test' &&
    nodeEnv !== 'production'
  ) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }
  const isProduction = nodeEnv === 'production';

  const portValue = env.PORT ?? '4000';
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const swagger = env.SWAGGER_ENABLED;
  if (swagger !== undefined && swagger !== 'true' && swagger !== 'false') {
    throw new Error('SWAGGER_ENABLED must be true or false.');
  }

  const uri = env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error('MONGODB_URI is required.');
  }
  try {
    // The driver parses the URI here. Network I/O starts when it connects.
    new mongo.MongoClient(uri);
  } catch {
    throw new Error('MONGODB_URI must be a valid MongoDB connection URI.');
  }

  return {
    NODE_ENV: nodeEnv,
    app: {
      port,
      corsOrigins: parseCorsOrigins(env.CORS_ALLOWED_ORIGINS, isProduction),
      swaggerEnabled:
        swagger === undefined ? !isProduction : swagger === 'true',
    },
    database: {
      uri,
      options: {
        dbName: 'Lingora',
        serverSelectionTimeoutMS: 5000,
        bufferCommands: false,
      },
    },
  };
}

function parseCorsOrigins(value: string | undefined, isProduction: boolean) {
  if (value === undefined) {
    return isProduction ? [] : [...developmentOrigins];
  }
  if (!value.trim()) {
    return [];
  }

  const origins = value.split(',').map((entry) => {
    const origin = entry.trim();
    try {
      const url = new URL(origin);
      if (
        /^https?:\/\//i.test(origin) &&
        !url.hostname.includes('*') &&
        !url.username &&
        !url.password &&
        url.pathname === '/' &&
        !url.search &&
        !url.hash
      ) {
        return url.origin;
      }
    } catch {
      // Invalid URLs get the same configuration error as invalid origins.
    }
    throw new Error('CORS_ALLOWED_ORIGINS must contain only HTTP(S) origins.');
  });
  return [...new Set(origins)];
}
