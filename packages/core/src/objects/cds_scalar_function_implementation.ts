import {AbstractObject} from "./_abstract_object";

export class CDSScalarFunctionImplementation extends AbstractObject {

  public getType(): string {
    return "DSFI";
  }

  public getAllowedNaming() {
    return {
      maxLength: 30,
      allowNamespace: true,
    };
  }
}
