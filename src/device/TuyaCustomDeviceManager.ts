import TuyaOpenAPI from '../core/TuyaOpenAPI';
import TuyaDevice from './TuyaDevice';
import TuyaDeviceManager from './TuyaDeviceManager';

export default class TuyaCustomDeviceManager extends TuyaDeviceManager {

  constructor(
    public api: TuyaOpenAPI,
    public debug = false,
  ) {
    super(api, debug);
    this.mq.version = '2.0';
  }

  async getAssetList(parent_asset_id = -1) {
    // const res = await this.api.get('/v1.0/iot-03/users/assets', {
    const res = await this.api.get(`/v1.0/iot-02/assets/${parent_asset_id}/sub-assets`, {
      'page_no': 0,
      'page_size': 100,
    });
    return res;
  }

  async authorizeAssetList(uid: string, asset_ids: string[] = [], authorized_children = false) {
    const res = await this.api.post(`/v1.0/iot-03/users/${uid}/actions/batch-assets-authorized`, {
      asset_ids: asset_ids.join(','),
      authorized_children,
    });
    return res;
  }

  async getAssetDeviceIDList(assetID: string) {
    let deviceIDs: string[] = [];
    const params = {
      page_size: 50,
    };
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const res = await this.api.get(`/v1.0/iot-02/assets/${assetID}/devices`, params);
      deviceIDs = deviceIDs.concat((res.result.list as []).map(item => item['device_id']));
      params['last_row_key'] = res.result.last_row_key;
      if (!res.result.has_next) {
        break;
      }
    }

    return deviceIDs;
  }

  /**
   * Get the IDs of the devices that belong to the app accounts linked to the project
   * (`Devices` > `Link Tuya App Account`). Works with the project token, no asset needed.
   * @returns Device ID list, or `undefined` if the request failed.
   */
  async getLinkedDeviceIDList() {
    let deviceIDs: string[] = [];
    const params = {
      size: 20,
    };
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const res = await this.api.get('/v1.0/iot-01/associated-users/devices', params);
      if (res.success === false) {
        this.log.warn('Get linked app account devices failed. code = %s, msg = %s', res.code, res.msg);
        return undefined;
      }
      deviceIDs = deviceIDs.concat((res.result.devices as []).map(item => item['id']));
      params['last_row_key'] = res.result.last_row_key;
      if (!res.result.has_more) {
        break;
      }
    }

    return deviceIDs;
  }

  async updateDevices(assetIDList: string[]) {

    let deviceIDs: string[] = [];
    for (const assetID of assetIDList) {
      deviceIDs = deviceIDs.concat(await this.getAssetDeviceIDList(assetID));
    }

    return this.updateDevicesByIDs(deviceIDs);
  }

  async updateDevicesByIDs(deviceIDs: string[]) {
    if (deviceIDs.length === 0) {
      return [];
    }

    const res = await this.getDeviceListInfo(deviceIDs);
    const devices = (res.result.devices as []).map(obj => new TuyaDevice(obj));

    for (const device of devices) {
      device.schema = await this.getDeviceSchema(device.id);
    }

    // this.log.debug('Devices updated.\n', JSON.stringify(devices, null, 2));
    this.devices = devices;
    return devices;
  }

}
