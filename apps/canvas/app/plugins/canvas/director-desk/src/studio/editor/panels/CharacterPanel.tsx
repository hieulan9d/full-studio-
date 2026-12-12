import { MotionPanel } from "./MotionPanel";
import { useMemo, useState } from "react";
import {
  InspectorAxisGroup,
  InspectorColorField,
  InspectorPanel,
  InspectorRangeNumberField,
  InspectorTextField,
  InspectorSection,
} from "./InspectorControls";
import { MANNEQUIN_POSE_PRESETS } from "../presets/mannequinPosePresets";
import { getCrowdAnchorTransform, useDirectorStore } from "../store/directorStore";

function replaceAxis(tuple: [number, number, number], axis: 0 | 1 | 2, value: number): [number, number, number] {
  return tuple.map((item, index) => (index === axis ? value : item)) as [number, number, number];
}

export function CharacterPanel() {
  const [activeTab, setActiveTab] = useState<"properties" | "pose" | "motion">("properties");
  const selectedCrowdId = useDirectorStore((state) => state.selectedCrowdId);
  const selectedObjectId = useDirectorStore((state) => state.selectedObjectId);
  const objects = useDirectorStore((state) => state.project.objects);
  const updateObjectName = useDirectorStore((state) => state.updateObjectName);
  const updateCrowdLabel = useDirectorStore((state) => state.updateCrowdLabel);
  const updateObjectTransform = useDirectorStore((state) => state.updateObjectTransform);
  const updateCrowdTransform = useDirectorStore((state) => state.updateCrowdTransform);
  const updateUniformScale = useDirectorStore((state) => state.updateUniformScale);
  const updateCrowdUniformScale = useDirectorStore((state) => state.updateCrowdUniformScale);
  const updateObjectColor = useDirectorStore((state) => state.updateObjectColor);
  const updateCrowdColor = useDirectorStore((state) => state.updateCrowdColor);
  const applyPosePreset = useDirectorStore((state) => state.applyPosePreset);
  const applyCrowdPosePreset = useDirectorStore((state) => state.applyCrowdPosePreset);
  const updatePoseControl = useDirectorStore((state) => state.updatePoseControl);
  const updateCrowdPoseControl = useDirectorStore((state) => state.updateCrowdPoseControl);

  const selection = useMemo(() => {
    const role = objects.find((item) => item.id === selectedObjectId && item.kind === "character");

    if (selectedCrowdId) {
      const crowdMembers = objects.filter((item) => item.kind === "character" && item.crowdId === selectedCrowdId);
      const crowdAnchor = getCrowdAnchorTransform(objects, selectedCrowdId);

      if (crowdMembers.length && crowdAnchor) {
        return {
          mode: "crowd" as const,
          crowdId: selectedCrowdId,
          crowdMembers,
          crowdAnchor,
          role: crowdMembers[crowdMembers.length - 1] ?? crowdMembers[0],
          name: crowdMembers[0]?.crowdLabel ?? "Đám đông",
          color: crowdMembers[0]?.color ?? "#4F8EF7",
        };
      }
    }

    if (!role) return null;

    return {
      mode: "single" as const,
      crowdId: null,
      crowdMembers: [role],
      crowdAnchor: role.transform,
      role,
      name: role.name,
      color: role.color ?? "#4F8EF7",
    };
  }, [objects, selectedCrowdId, selectedObjectId]);

  if (!selection) return null;

  const role = selection.role;
  const roleColor = selection.color;
  const transform = selection.crowdAnchor;
  const isCrowd = selection.mode === "crowd";
  const tab = isCrowd && activeTab === "motion" ? "properties" : activeTab;
  const poseGroups = [
    {
      title: "Toàn thân",
      controls: [
        { key: "body.pitch", label: "Nghiêng trước" },
        { key: "body.yaw", label: "Xoay thân" },
        { key: "body.roll", label: "Nghiêng bên" },
      ],
    },
    {
      title: "Thân trên",
      controls: [
        { key: "torso.pitch", label: "Cúi trước" },
        { key: "torso.yaw", label: "Vặn mình" },
        { key: "torso.roll", label: "Nghiêng bên" },
      ],
    },
    {
      title: "Đầu",
      controls: [
        { key: "head.pitch", label: "Gật đầu" },
        { key: "head.yaw", label: "Quay đầu" },
        { key: "head.roll", label: "Nghiêng đầu" },
      ],
    },
    {
      title: "Vai trái",
      controls: [
        { key: "leftShoulder.pitch", label: "Nâng trước" },
        { key: "leftShoulder.spread", label: "Dang ngang" },
        { key: "leftShoulder.twist", label: "Xoay vai" },
      ],
    },
    {
      title: "Vai phải",
      controls: [
        { key: "rightShoulder.pitch", label: "Nâng trước" },
        { key: "rightShoulder.spread", label: "Dang ngang" },
        { key: "rightShoulder.twist", label: "Xoay vai" },
      ],
    },
    {
      title: "Khuỷu tay trái",
      controls: [{ key: "leftElbow.bend", label: "Gập" }],
    },
    {
      title: "Khuỷu tay phải",
      controls: [{ key: "rightElbow.bend", label: "Gập" }],
    },
    {
      title: "Hông trái",
      controls: [
        { key: "leftHip.pitch", label: "Nâng đùi" },
        { key: "leftHip.spread", label: "Dang ngang" },
        { key: "leftHip.twist", label: "Xoay hông" },
      ],
    },
    {
      title: "Hông phải",
      controls: [
        { key: "rightHip.pitch", label: "Nâng đùi" },
        { key: "rightHip.spread", label: "Dang ngang" },
        { key: "rightHip.twist", label: "Xoay hông" },
      ],
    },
    {
      title: "Gối trái",
      controls: [{ key: "leftKnee.bend", label: "Gập" }],
    },
    {
      title: "Gối phải",
      controls: [{ key: "rightKnee.bend", label: "Gập" }],
    },
  ] as const;

  return (
    <InspectorPanel
      title="Nhân vật"
      ariaLabel="Bảng thuộc tính nhân vật"
      className="character-inspector"
      tabs={[
        { label: "Thuộc tính", active: tab === "properties", onClick: () => setActiveTab("properties") },
        ...(!isCrowd ? [{ label: "Quỹ đạo", active: tab === "motion", onClick: () => setActiveTab("motion") }] : []),
        { label: "Tư thế", active: tab === "pose", onClick: () => setActiveTab("pose") },
      ]}
    >
      {tab === "motion" ? <MotionPanel key={role.id} object={role} /> : tab === "properties" ? (
        <>
          <InspectorTextField
            label="Tên"
            ariaLabel="Tên nhân vật"
            value={selection.name}
            onChange={(value) => {
              if (isCrowd && selection.crowdId) {
                updateCrowdLabel(selection.crowdId, value);
                return;
              }

              updateObjectName(role.id, value);
            }}
          />
          <InspectorAxisGroup
            label="Vị trí"
            axes={[
              {
                axis: "X",
                ariaLabel: "Vị trí nhân vật X",
                value: transform.position[0],
                onChange: (value) =>
                  isCrowd && selection.crowdId
                    ? updateCrowdTransform(selection.crowdId, {
                        position: replaceAxis(transform.position, 0, Number(value)),
                      })
                    : updateObjectTransform(role.id, {
                        position: replaceAxis(transform.position, 0, Number(value)),
                      }),
              },
              {
                axis: "Y",
                ariaLabel: "Vị trí nhân vật Y",
                value: transform.position[1],
                onChange: (value) =>
                  isCrowd && selection.crowdId
                    ? updateCrowdTransform(selection.crowdId, {
                        position: replaceAxis(transform.position, 1, Number(value)),
                      })
                    : updateObjectTransform(role.id, {
                        position: replaceAxis(transform.position, 1, Number(value)),
                      }),
              },
              {
                axis: "Z",
                ariaLabel: "Vị trí nhân vật Z",
                value: transform.position[2],
                onChange: (value) =>
                  isCrowd && selection.crowdId
                    ? updateCrowdTransform(selection.crowdId, {
                        position: replaceAxis(transform.position, 2, Number(value)),
                      })
                    : updateObjectTransform(role.id, {
                        position: replaceAxis(transform.position, 2, Number(value)),
                      }),
              },
            ]}
          />
          <InspectorAxisGroup
            label="Xoay"
            axes={[
              {
                axis: "X",
                ariaLabel: "Xoay nhân vật X",
                value: transform.rotation[0],
                onChange: (value) =>
                  isCrowd && selection.crowdId
                    ? updateCrowdTransform(selection.crowdId, {
                        rotation: replaceAxis(transform.rotation, 0, Number(value)),
                      })
                    : updateObjectTransform(role.id, {
                        rotation: replaceAxis(transform.rotation, 0, Number(value)),
                      }),
              },
              {
                axis: "Y",
                ariaLabel: "Xoay nhân vật Y",
                value: transform.rotation[1],
                onChange: (value) =>
                  isCrowd && selection.crowdId
                    ? updateCrowdTransform(selection.crowdId, {
                        rotation: replaceAxis(transform.rotation, 1, Number(value)),
                      })
                    : updateObjectTransform(role.id, {
                        rotation: replaceAxis(transform.rotation, 1, Number(value)),
                      }),
              },
              {
                axis: "Z",
                ariaLabel: "Xoay nhân vật Z",
                value: transform.rotation[2],
                onChange: (value) =>
                  isCrowd && selection.crowdId
                    ? updateCrowdTransform(selection.crowdId, {
                        rotation: replaceAxis(transform.rotation, 2, Number(value)),
                      })
                    : updateObjectTransform(role.id, {
                        rotation: replaceAxis(transform.rotation, 2, Number(value)),
                      }),
              },
            ]}
          />
          <InspectorAxisGroup
            label="Tỷ lệ"
            axes={[
              {
                axis: "X",
                ariaLabel: "Tỷ lệ nhân vật X",
                step: "0.01",
                value: transform.scale[0],
                onChange: (value) =>
                  isCrowd && selection.crowdId
                    ? updateCrowdTransform(selection.crowdId, {
                        scale: replaceAxis(transform.scale, 0, Number(value)),
                      })
                    : updateObjectTransform(role.id, {
                        scale: replaceAxis(transform.scale, 0, Number(value)),
                      }),
              },
              {
                axis: "Y",
                ariaLabel: "Tỷ lệ nhân vật Y",
                step: "0.01",
                value: transform.scale[1],
                onChange: (value) =>
                  isCrowd && selection.crowdId
                    ? updateCrowdTransform(selection.crowdId, {
                        scale: replaceAxis(transform.scale, 1, Number(value)),
                      })
                    : updateObjectTransform(role.id, {
                        scale: replaceAxis(transform.scale, 1, Number(value)),
                      }),
              },
              {
                axis: "Z",
                ariaLabel: "Tỷ lệ nhân vật Z",
                step: "0.01",
                value: transform.scale[2],
                onChange: (value) =>
                  isCrowd && selection.crowdId
                    ? updateCrowdTransform(selection.crowdId, {
                        scale: replaceAxis(transform.scale, 2, Number(value)),
                      })
                    : updateObjectTransform(role.id, {
                        scale: replaceAxis(transform.scale, 2, Number(value)),
                      }),
              },
            ]}
          />
          <InspectorRangeNumberField
            label="Thu phóng đồng nhất"
            rangeAriaLabel="Thanh trượt thu phóng đồng nhất"
            numberAriaLabel="Thu phóng đồng nhất"
            max="3"
            min="0.2"
            step="0.01"
            value={transform.scale[0]}
            onValueChange={(value) =>
              isCrowd && selection.crowdId
                ? updateCrowdUniformScale(selection.crowdId, Number(value))
                : updateUniformScale(role.id, Number(value))
            }
          />
          <InspectorColorField
            label="Màu sắc"
            colorAriaLabel="Màu nhân vật"
            hexAriaLabel="Mã màu HEX nhân vật"
            value={roleColor}
            onColorChange={(value) =>
              isCrowd && selection.crowdId ? updateCrowdColor(selection.crowdId, value) : updateObjectColor(role.id, value)
            }
            onHexChange={(value) =>
              isCrowd && selection.crowdId ? updateCrowdColor(selection.crowdId, value) : updateObjectColor(role.id, value)
            }
          />
        </>
      ) : (
        <InspectorSection title="Tư thế mẫu" className="pose-preset-section">
          {role.characterRig ? (
            <>
              <div className="preset-grid">
                {MANNEQUIN_POSE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    className={role.characterRig?.posePresetId === preset.id ? "is-active" : undefined}
                    type="button"
                    onClick={() =>
                      isCrowd && selection.crowdId
                        ? applyCrowdPosePreset(selection.crowdId, preset.id)
                        : applyPosePreset(role.id, preset.id)
                    }
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <InspectorSection title="Tinh chỉnh tư thế" className="pose-adjust-section">
                <div className="pose-groups">
                  {poseGroups.map((group) => (
                    <section key={group.title} className="pose-group">
                      <h4>{group.title}</h4>
                      {group.controls.map((control) => (
                        <InspectorRangeNumberField
                          key={control.key}
                          label={control.label}
                          rangeAriaLabel={`Thanh trượt ${group.title} · ${control.label}`}
                          numberAriaLabel={`${group.title} · ${control.label}`}
                          max="90"
                          min="-90"
                          step="1"
                          value={role.characterRig?.controls[control.key] ?? 0}
                          onValueChange={(value) =>
                            isCrowd && selection.crowdId
                              ? updateCrowdPoseControl(selection.crowdId, control.key, Number(value))
                              : updatePoseControl(role.id, control.key, Number(value))
                          }
                        />
                      ))}
                    </section>
                  ))}
                </div>
              </InspectorSection>
            </>
          ) : (
            <p>Mô hình này chưa nhận diện được bộ xương humanoid chuẩn, tạm chưa hỗ trợ chỉnh tư thế.</p>
          )}
        </InspectorSection>
      )}
    </InspectorPanel>
  );
}
