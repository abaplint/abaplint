import {AbstractObject} from "./_abstract_object";

export class WebDynproComponentConfiguration extends AbstractObject {

  public getType(): string {
    return "WDCC";
  }

  public getAllowedNaming() {
    return {
      maxLength: 34,
      allowNamespace: true,
    };
  }
}