import {AbstractObject} from "./_abstract_object";

export class WebDynproApplicationConfiguration extends AbstractObject {

  public getType(): string {
    return "WDCA";
  }

  public getAllowedNaming() {
    return {
      maxLength: 34,
      allowNamespace: true,
    };
  }
}