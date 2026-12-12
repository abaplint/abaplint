import {AbstractObject} from "./_abstract_object";

export class EcattSystemDataContainer extends AbstractObject {

  public getType(): string {
    return "ECSD";
  }

  public getAllowedNaming() {
    return {
      maxLength: 30,
      allowNamespace: true,
    };
  }
}
