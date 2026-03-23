export interface PkgHealthConfig {
  include?: {
    dev?: boolean;
    peer?: boolean;
    optional?: boolean;
  };

  weights?: {
    maintenance?: number;
    license?: number;
    size?: number;
    deprecation?: number;
    unused?: number;
  };

  thresholds?: {
    maintenance?: {
      staleDays?: number;
      criticalStaleDays?: number;
    };
    size?: {
      maxUnpackedSize?: number;
      maxDependencies?: number;
    };
    license?: {
      allowed?: string[];
      blocked?: string[];
    };
  };

  unused?: {
    srcPaths?: string[];
    ignore?: string[];
  };

  ignore?: string[];

  registry?: {
    url?: string;
    concurrency?: number;
    timeout?: number;
  };
}
