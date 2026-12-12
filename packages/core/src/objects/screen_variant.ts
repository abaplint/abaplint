import {AbstractObject} from "./_abstract_object";

export class ScreenVariant extends AbstractObject {

  public getType(): string {
    return "SCVI";
  }

  public getAllowedNaming() {
    return { // todo, verify
      maxLength: 30,
      allowNamespace: true,
      // names can contain "#" and spaces
      customRegex: /^(\/[A-Z_\d]{3,8}\/)?[A-Z_\d<> #]+$/i,
    };
  }
}