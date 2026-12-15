import {IRegistryLookup} from "./_iregistry";
import {IObject} from "./objects/_iobject";
import {IConfiguration} from "./_config";
import {IDDICReferences} from "./_iddic_references";
import {IMSAGReferences} from "./_imsag_references";

/** delegates to a registry, keeps the type and name of each getObject that found nothing: a DDIC type built through
 * it lists the lookups that found nothing, so that adding such an object sets the type's object dirty. Objects built
 * along the way get the wrapper as their registry, so their lookups are listed too */
export class UnresolvedRecordingRegistry implements IRegistryLookup {
  private readonly reg: IRegistryLookup;
  private readonly unresolved: {type: string, name: string}[] = [];

  public constructor(reg: IRegistryLookup) {
    this.reg = reg;
  }

  public listUnresolved(): readonly {type: string, name: string}[] {
    return this.unresolved;
  }

  public getObject(type: string | undefined, name: string | undefined): IObject | undefined {
    const found = this.reg.getObject(type, name);
    if (found === undefined && type !== undefined && name !== undefined) {
      this.unresolved.push({type, name});
    }
    return found;
  }

  public getObjectsByType(type: string): Generator<IObject, void, undefined> {
    return this.reg.getObjectsByType(type);
  }

  public getConfig(): IConfiguration {
    return this.reg.getConfig();
  }

  public inErrorNamespace(name: string): boolean {
    return this.reg.inErrorNamespace(name);
  }

  public getDDICReferences(): IDDICReferences {
    return this.reg.getDDICReferences();
  }

  public getMSAGReferences(): IMSAGReferences {
    return this.reg.getMSAGReferences();
  }
}
