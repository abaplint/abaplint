import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Issue} from "../../../src/issue";
import {Config} from "../../../src/config";
import {IRegistry} from "../../../src/_iregistry";
import {getABAPObjects} from "../../get_abap";
import {LanguageVersion, Release, ReleaseName, ABAPRelease} from "../../../src/version";
import {MemoryFile} from "../../../src/files/memory_file";

// helpers for the syntax tests, keep this file free of tests: everything importing it would run them again in parallel mode

export function run(reg: IRegistry, globalConstants?: string[], release?: ABAPRelease, errorNamespace?: string,
                    languageVersion?: LanguageVersion, ambigiousVoids?: string[]): Issue[] {
  let ret: Issue[] = [];

  const config = reg.getConfig().get();
  if (globalConstants) {
    config.syntax.globalConstants = globalConstants;
  }
  if (ambigiousVoids) {
    config.syntax.ambigiousVoids = ambigiousVoids;
  }
  if (release || languageVersion) {
    config.syntax.version = {
      release: (release ?? Release.Newest).name as ReleaseName,
      language: languageVersion ?? LanguageVersion.Normal,
    };
  }
  if (errorNamespace) {
    config.syntax.errorNamespace = errorNamespace;
  }
  reg.setConfig(new Config(JSON.stringify(config)));
  reg.parse();

  for (const obj of getABAPObjects(reg)) {
    for (const file of obj.getABAPFiles()) {
      if (file.getStructure() === undefined) {
        throw new Error("check variables test, parser error");
      }
    }
    ret = ret.concat(new SyntaxLogic(reg, obj).run().issues);
  }
  return ret;
}

export function runMulti(objects: {filename: string, contents: string}[]): Issue[] {
  const reg = new Registry();
  for (const obj of objects) {
    const file = new MemoryFile(obj.filename, obj.contents);
    reg.addFile(file);
  }
  return run(reg);
}

export function runClass(abap: string): Issue[] {
  const file = new MemoryFile("zcl_foobar.clas.abap", abap);
  const reg = new Registry().addFile(file);
  return run(reg);
}

export function runInterface(abap: string): Issue[] {
  const file = new MemoryFile("zif_foobar.intf.abap", abap);
  const reg = new Registry().addFile(file);
  return run(reg);
}

export function runProgram(abap: string, globalConstants?: string[], release?: ABAPRelease, errorNamespace?: string,
                           languageVersion?: LanguageVersion, ambigiousVoids?: string[]): Issue[] {
  const file = new MemoryFile("zfoobar.prog.abap", abap);
  const reg: IRegistry = new Registry().addFile(file);
  return run(reg, globalConstants, release, errorNamespace, languageVersion, ambigiousVoids);
}
