from django.db import migrations, models


def set_light_yellow_bg(apps, schema_editor):
    NewArrivalSetting = apps.get_model("homepage", "NewArrivalSetting")
    NewArrivalSetting.objects.filter(bg_color="#F4FBF9").update(bg_color="#FEF9E7")
    NewArrivalSetting.objects.filter(bg_color="").update(bg_color="#FEF9E7")


class Migration(migrations.Migration):

    dependencies = [
        ("homepage", "0020_newarrivalsetting_newarrivalproduct"),
    ]

    operations = [
        migrations.AlterField(
            model_name="newarrivalsetting",
            name="bg_color",
            field=models.CharField(
                blank=True,
                default="#FEF9E7",
                help_text="Hex code or CSS color string for the section background.",
                max_length=50,
                verbose_name="Background Color",
            ),
        ),
        migrations.RunPython(set_light_yellow_bg, migrations.RunPython.noop),
    ]
