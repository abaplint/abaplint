import {AbstractObject} from "./_abstract_object";

export class ScreenVariant extends AbstractObject {

  public getType(): string {
    return "SCVI";
  }

  public getAllowedNaming() {
    return { // todo, verify
      maxLength: 30,
      allowNamespace: true,
      // names can contain "/", eg. "ZTEST G/L US", and "#"
      customRegex: /^[A-Z_\d<> #/]+$/i,
    };
  }
}