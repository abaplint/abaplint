import * as abaplint from "@abaplint/core";
import * as path from "path";
import {FileOperations} from "./file_operations";
import {PartialFS} from "./partial_fs";

interface IRename {
  type: string;
  oldName: string;
  newName: string;
  maxLength: number;
  /** what the log shows as the old name, the file name of a MIME object */
  label?: string;
}

/** the file name of a MIME object is the last part of its URL, which is at most 255 characters */
const MIME_FILE_NAME_MAX_LENGTH = 255;

export class Rename {
  private readonly reg: abaplint.IRegistry;
  private readonly deletedFiles: Set<string>;
  private readonly addedFiles: Set<string>;
  private readonly updatedFiles: Set<string>;

  public constructor(reg: abaplint.IRegistry) {
    this.reg = reg;

    this.deletedFiles = new Set<string>();
    this.addedFiles = new Set<string>();
    this.updatedFiles = new Set<string>();
  }

  public run(config: abaplint.IConfig, base: string, fs: PartialFS, quiet?: boolean) {
    const rconfig = config.rename;
    if (rconfig === undefined) {
      return;
    }

    this.skip(rconfig);
    const dependencyFiles = this.dependencyFiles();
    const renamer = this.rename(rconfig, quiet);
    this.addUpdated(renamer.renameBySettings(rconfig));
    this.dropDependencyFiles(dependencyFiles);
    if (rconfig.output === undefined || rconfig.output === "") {
      // write changes inline
      this.deletedFiles.forEach(f => {
        if (quiet !== true) {
          console.log("rm " + f);
        }
        fs.rmSync(f);
      });
      this.addedFiles.forEach(f => {
        if (quiet !== true) {
          console.log("write " + f);
        }
        const file = this.reg.getFileByName(f);
        if (file !== undefined) {
          fs.writeFileSync(file.getFilename(), file.getRaw());
        }
      });
      this.updatedFiles.forEach(f => {
        if (quiet !== true) {
          console.log("update " + f);
        }
        const file = this.reg.getFileByName(f);
        if (file !== undefined) {
          fs.writeFileSync(file.getFilename(), file.getRaw());
        }
      });
    } else {
      // output full registry contents to output folder
      this.write(rconfig, base, fs);
    }
  }

  ////////////////////////

  private write(rconfig: abaplint.IRenameSettings, base: string, fs: PartialFS) {
    const outputFolder = base + path.posix.sep + rconfig.output;
    console.log("Base: " + base);
    console.log("Output folder: " + outputFolder);
    FileOperations.deleteFolderRecursive(outputFolder);

    const myBase = path.resolve(base);

    for (const o of this.reg.getObjects()) {
      if (this.reg.isDependency(o) === true) {
        continue;
      }
      for (const f of o.getFiles()) {
        // strip the long-path prefix (Windows), then take the path relative to the base,
        // path.relative ignores case on Windows, where the drive letter case can differ
        const filename = f.getFilename().replace(/^[\\/]{2}\?[\\/]/, "");
        // a file above the base, eg. files = "/../../src/**", is relative "../../src/..",
        // the leading ".." are dropped, so it is written below the output folder
        const relative = FileOperations.toUnixPath(path.relative(myBase, filename)).replace(/^(\.\.\/)+/, "");
        const n = outputFolder + path.posix.sep + relative;
        console.log("Write " + n);
        fs.mkdirSync(path.dirname(n), {recursive: true});
        fs.writeFileSync(n, f.getRaw());
      }
    }
  }

  private dependencyFiles(): Set<string> {
    const files = new Set<string>();
    for (const o of this.reg.getObjects()) {
      if (this.reg.isDependency(o) === true) {
        o.getFiles().forEach(f => files.add(f.getFilename()));
      }
    }
    return files;
  }

  /** with rename.dependencies an object of a dependency is renamed in the registry, so the references in
   *  the own files follow, but the files of the dependencies are neither written nor deleted */
  private dropDependencyFiles(before: Set<string>) {
    const isDependency = (f: string) => before.has(f) || this.reg.isFileDependency(f);
    for (const set of [this.deletedFiles, this.addedFiles, this.updatedFiles]) {
      for (const f of Array.from(set)) {
        if (isDependency(f)) {
          set.delete(f);
        }
      }
    }
  }

  /** the files changed by a step after the renaming, a file added by the renaming is written anyhow */
  private addUpdated(result: ReturnType<abaplint.Rename["rename"]>) {
    result.updatedFiles.forEach(f => {
      if (this.addedFiles.has(f) === false) {
        this.updatedFiles.add(f);
      }
    });
  }

  private rename(rconfig: abaplint.IRenameSettings, quiet?: boolean): abaplint.Rename {
    const renames = this.findRenames(rconfig);
    this.checkLengths(renames);

    const renamer = new abaplint.Rename(this.reg);
    for (const r of renames) {
      if (quiet !== true) {
        console.log("Renaming " + r.type + " " + (r.label ?? r.oldName).padEnd(30, " ") + " -> " + r.newName);
      }

      this.addStep(renamer.rename(r.type, r.oldName, r.newName));
    }
    return renamer;
  }

  /** a file can be renamed by two steps, eg. a function module file by its group and by its module:
   *  the name in between is not on disk, it is neither deleted nor written */
  private addStep(result: ReturnType<abaplint.Rename["rename"]>) {
    result.deletedFiles.forEach(f => {
      if (this.addedFiles.delete(f) === false) {
        this.deletedFiles.add(f);
      }
      this.updatedFiles.delete(f);
    });
    result.addedFiles.forEach(f => {
      if (this.deletedFiles.delete(f) === true) {
        this.updatedFiles.add(f);
      } else {
        this.addedFiles.add(f);
      }
    });
    result.updatedFiles.forEach(f => {
      if (this.addedFiles.has(f) === false) {
        this.updatedFiles.add(f);
      }
    });
  }

  /** the objects to rename, each with its entry in names, else with the first pattern that matches it */
  private findRenames(rconfig: abaplint.IRenameSettings): IRename[] {
    const renames: IRename[] = [];
    for (const o of this.reg.getObjects()) {
      if (this.reg.isDependency(o) === true && rconfig.dependencies !== true) {
        continue;
      }
      if (o instanceof abaplint.Objects.MIMEObject) {
        // the name of a MIME object is a GUID, the patterns match its file name, the last part of its URL
        const url = o.isFolder() ? undefined : o.getURL();
        const fileName = url?.substring(url.lastIndexOf("/") + 1) || undefined;
        const mime = fileName === undefined ? undefined : this.findRename(rconfig, "SMIM", fileName, MIME_FILE_NAME_MAX_LENGTH);
        if (mime !== undefined) {
          renames.push({...mime, oldName: o.getName(), label: fileName});
        }
        continue;
      }
      const found = this.findRename(rconfig, o.getType(), o.getName(), o.getAllowedNaming().maxLength);
      if (found !== undefined) {
        renames.push(found);
      }
      // the function modules of a group are renamed as FUNC, they are not objects of their own
      if (o instanceof abaplint.Objects.FunctionGroup) {
        for (const module of o.getModules()) {
          const func = this.findRename(rconfig, "FUNC", module.getName(), 30);
          if (func !== undefined) {
            renames.push(func);
          }
        }
      }
    }
    // a behavior definition is renamed with the data definition of the same name
    const ddls = new Set(renames.filter(r => r.type === "DDLS").map(r => r.oldName.toUpperCase()));
    return renames.filter(r => r.type !== "BDEF" || ddls.has(r.oldName.toUpperCase()) === false);
  }

  /** the entry in names, else the first pattern that matches */
  private findRename(rconfig: abaplint.IRenameSettings, type: string, name: string, maxLength: number): IRename | undefined {
    const named = (rconfig.names || []).find(n =>
      n.type.toUpperCase() === type && n.oldName.toUpperCase() === name.toUpperCase());
    if (named !== undefined) {
      return {type, oldName: name, newName: named.newName, maxLength};
    }
    for (const p of rconfig.patterns || []) {
      const regex = new RegExp(p.oldName, "i");
      if (type.match(p.type) && regex.exec(name)) {
        return {type, oldName: name, newName: name.replace(regex, p.newName), maxLength};
      }
    }
    return undefined;
  }

  /** Nothing is renamed if a new name is too long, and the error lists all of them: a pattern
   *  that adds characters typically pushes several names over the limit, not one */
  private checkLengths(renames: IRename[]) {
    const tooLong = renames.filter(r => r.newName.length > r.maxLength);
    if (tooLong.length > 0) {
      throw new Error("Name not allowed, " + tooLong.length + " new name(s) too long:\n" + tooLong.map(r =>
        "  " + r.type + " " + r.oldName + " -> " + r.newName + ", " + r.newName.length +
        " characters, at most " + r.maxLength).join("\n") +
        "\nan entry in rename.names gives an object a name of its own");
    }
  }

  private skip(rconfig: abaplint.IRenameSettings) {
    if (rconfig.skip) {
      for (const s of rconfig.skip) {
        const all: abaplint.IFile[] = [];
        for (const f of this.reg.getFiles()) {
          all.push(f);
        }
        for (const n of all) {
          if (n.getFilename().match(s)) {
            console.log(n.getFilename() + " skipped");
            this.reg.removeFile(n);
          }
        }
      }
      this.reg.parse();
    }
  }
}