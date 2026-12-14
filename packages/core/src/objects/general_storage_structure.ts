import {AbstractObject} from "./_abstract_object";

export class GeneralStorageStructure extends AbstractObject {

  public getType(): string {
    return "SHI3";
  }

  public getAllowedNaming() {
    return {
      maxLength: 32,
      allowNamespace: true,
      // names can contain "-"
      customRegex: /^(\/[A-Z_\d]{3,8}\/)?[A-Z_\d<> -]+$/i,
    };
  }
}