import {CreateFile, DeleteFile, Range, RenameFile, TextDocumentEdit, TextEdit, WorkspaceEdit} from "vscode-languageserver-types";
import {IRegistry} from "../../_iregistry";
import {AbstractObject} from "../_abstract_object";
import {IObject} from "../_iobject";
import {IFile} from "../../files/_ifile";
import {ObjectRenamer} from "./_object_renamer";
import {RenamerHelper} from "./renamer_helper";

type Change = TextDocumentEdit | CreateFile | RenameFile | DeleteFile;

/** The name of a Gateway service (IWSV) or model (IWMO) object is the technical name padded with
 *  blanks, then the four digit version, "ZFOO_SRV<blanks>0001". The new name keeps the version and the
 *  column of the version, it can be given with or without them */
export function gatewayObjectName(oldObjectName: string, newName: string): {name: string, technical: string, version: string} {
  const old = /^(\S+)\s+(\d{4})$/.exec(oldObjectName.toUpperCase());
  if (old === null) {
    return {name: newName.toUpperCase(), technical: newName.toUpperCase(), version: ""};
  }
  const given = /^(\S+)(?:\s+(\d{4}))?$/.exec(newName.trim().toUpperCase());
  const technical = given ? given[1] : newName.trim().toUpperCase();
  const version = given?.[2] ?? old[2];
  const width = oldObjectName.length - old[2].length;
  return {name: technical.padEnd(width, " ") + version, technical, version};
}

/** <TAG>old</TAG> -> <TAG>new</TAG> for each of the tags, in the whole file or only inside the
 *  elements of the given block tag. The value is matched as a whole, upper case */
export function gatewayValueEdits(file: IFile | undefined, tags: string[], oldValue: string, newValue: string,
                                  block?: string): TextDocumentEdit[] {
  if (file === undefined) {
    return [];
  }
  const changes: TextDocumentEdit[] = [];
  const rows = file.getRawRows();
  let depth = 0;
  for (let i = 0; i < rows.length; i++) {
    const trimmed = rows[i].trim();
    if (block !== undefined) {
      if (trimmed === "<" + block + ">") {
        depth++;
        continue;
      } else if (trimmed === "</" + block + ">") {
        depth--;
        continue;
      } else if (depth <= 0) {
        continue;
      }
    }
    for (const tag of tags) {
      const search = "<" + tag + ">" + oldValue.toUpperCase() + "</" + tag + ">";
      const index = rows[i].indexOf(search);
      if (index >= 0) {
        const start = index + tag.length + 2;
        const range = Range.create(i, start, i, start + oldValue.length);
        changes.push(TextDocumentEdit.create({uri: file.getFilename(), version: 1}, [TextEdit.replace(range, newValue.toUpperCase())]));
      }
    }
  }
  return changes;
}

function local(reg: IRegistry, type: string): AbstractObject[] {
  return Array.from(reg.getObjectsByType(type)).filter(o => reg.isDependency(o) === false) as AbstractObject[];
}

/** Gateway service (IWSV). The service registration of the same version (IWSG, "<service>_<version>")
 *  is renamed with it, as are the references in the model registrations (IWOM) and the projects (IWPR) */
export class RenameGatewayService implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, _oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof AbstractObject) || obj.getType() !== "IWSV") {
      throw new Error("RenameGatewayService, not a service");
    }
    const helper = new RenamerHelper(this.reg);
    const target = gatewayObjectName(obj.getName(), newName);
    const oldTechnical = obj.getName().split(" ")[0].toUpperCase();
    const version = obj.getName().split(" ").pop()!;
    const newTechnical = target.technical;

    let changes: Change[] = [];
    changes = changes.concat(gatewayValueEdits(obj.getXMLFile(), ["TECHNICAL_NAME", "EXTERNAL_NAME", "GROUP_TECH_NAME"],
                                               oldTechnical, newTechnical));
    changes = changes.concat(helper.renameFiles(obj, obj.getName(), target.name));

    const oldIdentifier = oldTechnical + "_" + version;
    const newIdentifier = newTechnical + "_" + target.version;
    const registration = this.reg.getObject("IWSG", oldIdentifier) as AbstractObject | undefined;
    if (registration !== undefined && this.reg.isDependency(registration) === false) {
      const xml = registration.getXMLFile();
      changes = changes.concat(gatewayValueEdits(xml, ["SRV_IDENTIFIER", "VALUE"], oldIdentifier, newIdentifier));
      changes = changes.concat(gatewayValueEdits(xml, ["OBJECT_NAME", "SERVICE_NAME", "VALUE"], oldTechnical, newTechnical));
      changes = changes.concat(helper.renameFiles(registration, oldIdentifier, newIdentifier));
    }

    for (const model of local(this.reg, "IWOM")) {
      changes = changes.concat(gatewayValueEdits(model.getXMLFile(), ["EXTERNAL_NAME"], oldTechnical, newTechnical));
    }

    for (const project of local(this.reg, "IWPR")) {
      const xml = project.getXMLFile();
      changes = changes.concat(gatewayValueEdits(xml, ["TECHNICAL_NAME", "EXTERNAL_NAME"], oldTechnical, newTechnical, "_-IWBEP_-I_SBD_SV"));
      changes = changes.concat(gatewayValueEdits(xml, ["VALUE_NS"], oldTechnical, newTechnical, "_-IWBEP_-I_SBD_MD"));
      changes = changes.concat(helper.buildGatewayArtifactEdits(project, "IWSV", oldTechnical, newTechnical));
    }

    return {documentChanges: changes};
  }
}

/** Gateway model (IWMO). The model registration of the same version (IWOM, "<model>_<version>_BE") is
 *  renamed with it, as are the references in the services (IWSV), the service registrations (IWSG) and
 *  the projects (IWPR) */
export class RenameGatewayModel implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, _oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof AbstractObject) || obj.getType() !== "IWMO") {
      throw new Error("RenameGatewayModel, not a model");
    }
    const helper = new RenamerHelper(this.reg);
    const target = gatewayObjectName(obj.getName(), newName);
    const oldTechnical = obj.getName().split(" ")[0].toUpperCase();
    const version = obj.getName().split(" ").pop()!;
    const newTechnical = target.technical;

    let changes: Change[] = [];
    changes = changes.concat(gatewayValueEdits(obj.getXMLFile(), ["TECHNICAL_NAME"], oldTechnical, newTechnical));
    changes = changes.concat(helper.renameFiles(obj, obj.getName(), target.name));

    const oldVersioned = oldTechnical + "_" + version;
    const newVersioned = newTechnical + "_" + target.version;
    const oldIdentifier = oldVersioned + "_BE";
    const newIdentifier = newVersioned + "_BE";
    const registration = this.reg.getObject("IWOM", oldIdentifier) as AbstractObject | undefined;
    if (registration !== undefined && this.reg.isDependency(registration) === false) {
      const xml = registration.getXMLFile();
      changes = changes.concat(gatewayValueEdits(xml, ["MODEL_IDENTIFIER"], oldIdentifier, newIdentifier));
      changes = changes.concat(gatewayValueEdits(xml, ["EXT_MODEL_TNAME"], oldVersioned, newVersioned));
      changes = changes.concat(gatewayValueEdits(xml, ["MODEL_NAME"], oldTechnical, newTechnical));
      changes = changes.concat(helper.renameFiles(registration, oldIdentifier, newIdentifier));
    }

    for (const service of local(this.reg, "IWSV")) {
      changes = changes.concat(gatewayValueEdits(service.getXMLFile(), ["MODEL_TECH_NAME"], oldTechnical, newTechnical));
    }
    for (const group of local(this.reg, "IWSG")) {
      changes = changes.concat(gatewayValueEdits(group.getXMLFile(), ["MODEL_IDENTIFIER"], oldIdentifier, newIdentifier));
    }
    for (const project of local(this.reg, "IWPR")) {
      changes = changes.concat(gatewayValueEdits(project.getXMLFile(), ["TECHNICAL_NAME"], oldTechnical, newTechnical, "_-IWBEP_-I_SBD_MD"));
      changes = changes.concat(helper.buildGatewayArtifactEdits(project, "IWMO", oldTechnical, newTechnical));
    }

    return {documentChanges: changes};
  }
}

/** Gateway project (IWPR), the PROJECT of every entry of its XML and its file. The service and the
 *  model it generated keep their names, they are objects of their own */
export class RenameGatewayProject implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof AbstractObject) || obj.getType() !== "IWPR") {
      throw new Error("RenameGatewayProject, not a project");
    }
    const helper = new RenamerHelper(this.reg);
    let changes: Change[] = [];
    changes = changes.concat(gatewayValueEdits(obj.getXMLFile(), ["PROJECT"], oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));
    return {documentChanges: changes};
  }
}

/** OData V4 service group (G4BA), its GROUP_ID and EXTERNAL_GROUP_ID and its file */
export class RenameGatewayServiceGroup implements ObjectRenamer {
  private readonly reg: IRegistry;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public buildEdits(obj: IObject, oldName: string, newName: string): WorkspaceEdit | undefined {
    if (!(obj instanceof AbstractObject) || obj.getType() !== "G4BA") {
      throw new Error("RenameGatewayServiceGroup, not a service group");
    }
    const helper = new RenamerHelper(this.reg);
    let changes: Change[] = [];
    changes = changes.concat(gatewayValueEdits(obj.getXMLFile(), ["GROUP_ID", "EXTERNAL_GROUP_ID"], oldName, newName));
    changes = changes.concat(helper.renameFiles(obj, oldName, newName));
    return {documentChanges: changes};
  }
}
