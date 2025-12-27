const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, PermissionFlagsBits } = require('discord.js');
const fs = require('fs');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildPresences
    ]
});

const CONFIG_FILE = './config.json';

let config = {
    servers: {}
};

if (fs.existsSync(CONFIG_FILE)) {
    config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
}

function saveConfig() {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

const commands = [
    new SlashCommandBuilder()
        .setName('setroom')
        .setDescription('تحديد الروم اللي تبي تنبيهات عنه')
        .addChannelOption(option =>
            option.setName('channel')
                .setDescription('اختر الروم الصوتي')
                .setRequired(true))
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    
    new SlashCommandBuilder()
        .setName('addnotify')
        .setDescription('إضافة شخص يستلم الإشعارات')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('اختر الشخص')
                .setRequired(true))
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    
    new SlashCommandBuilder()
        .setName('removenotify')
        .setDescription('إزالة شخص من قائمة الإشعارات')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('اختر الشخص')
                .setRequired(true))
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    
    new SlashCommandBuilder()
        .setName('listnotify')
        .setDescription('عرض إعدادات الإشعارات الحالية')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    
    new SlashCommandBuilder()
        .setName('clearnotify')
        .setDescription('مسح جميع إعدادات الإشعارات')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
];

client.once('ready', async () => {
    console.log(`✅ البوت شغال: ${client.user.tag}`);
    
    const rest = new REST({ version: '10' }).setToken(process.env.BOT_TOKEN);
    
    try {
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands.map(cmd => cmd.toJSON()) }
        );
        console.log('✅ الأوامر تسجلت بنجاح');
    } catch (error) {
        console.error('خطأ في تسجيل الأوامر:', error);
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;
    
    const guildId = interaction.guildId;
    
    if (!config.servers[guildId]) {
        config.servers[guildId] = {
            watchChannel: null,
            notifyUsers: []
        };
    }
    
    const serverConfig = config.servers[guildId];
    
    if (interaction.commandName === 'setroom') {
        const channel = interaction.options.getChannel('channel');
        
        if (channel.type !== 2) {
            return interaction.reply({ content: '❌ لازم تختار روم صوتي!', ephemeral: true });
        }
        
        serverConfig.watchChannel = channel.id;
        saveConfig();
        
        await interaction.reply({ content: `✅ تم تحديد الروم: **${channel.name}**`, ephemeral: true });
    }
    
    else if (interaction.commandName === 'addnotify') {
        const user = interaction.options.getUser('user');
        
        if (serverConfig.notifyUsers.includes(user.id)) {
            return interaction.reply({ content: '⚠️ هذا الشخص موجود بالفعل في القائمة', ephemeral: true });
        }
        
        serverConfig.notifyUsers.push(user.id);
        saveConfig();
        
        await interaction.reply({ content: `✅ تمت إضافة **${user.username}** لقائمة الإشعارات`, ephemeral: true });
    }
    
    else if (interaction.commandName === 'removenotify') {
        const user = interaction.options.getUser('user');
        const index = serverConfig.notifyUsers.indexOf(user.id);
        
        if (index === -1) {
            return interaction.reply({ content: '❌ هذا الشخص مو موجود في القائمة', ephemeral: true });
        }
        
        serverConfig.notifyUsers.splice(index, 1);
        saveConfig();
        
        await interaction.reply({ content: `✅ تمت إزالة **${user.username}** من قائمة الإشعارات`, ephemeral: true });
    }
    
    else if (interaction.commandName === 'listnotify') {
        const channel = serverConfig.watchChannel 
            ? `<#${serverConfig.watchChannel}>` 
            : 'غير محدد';
        
        let usersList = 'لا يوجد';
        if (serverConfig.notifyUsers.length > 0) {
            usersList = serverConfig.notifyUsers.map(id => `<@${id}>`).join('\n');
        }
        
        await interaction.reply({
            content: `📋 **إعدادات الإشعارات**\n\n🎤 الروم المراقب: ${channel}\n\n👥 يستلمون الإشعارات:\n${usersList}`,
            ephemeral: true
        });
    }
    
    else if (interaction.commandName === 'clearnotify') {
        config.servers[guildId] = {
            watchChannel: null,
            notifyUsers: []
        };
        saveConfig();
        
        await interaction.reply({ content: '✅ تم مسح جميع الإعدادات', ephemeral: true });
    }
});

client.on('voiceStateUpdate', async (oldState, newState) => {
    console.log('شخص تحرك في روم صوتي');
    if (oldState.channelId === newState.channelId) return;
    
    const guildId = newState.guild.id;
    const serverConfig = config.servers[guildId];
    
    if (!serverConfig || !serverConfig.watchChannel) return;
    
    if (newState.channelId === serverConfig.watchChannel) {
        const member = newState.member;
        const channel = newState.channel;
        

        
        for (const userId of serverConfig.notifyUsers) {
            try {
                const user = await client.users.fetch(userId);
                await user.send({
                    content: `🔔 **إشعار جديد**\n\n👤 **${member.user.username}** دخل روم **${channel.name}**\n⏰ الوقت: <t:${Math.floor(Date.now() / 1000)}:R>\n\n📍 السيرفر: **${newState.guild.name}**`
                });
            } catch (error) {
                console.log(`ما قدرت أرسل رسالة خاصة لـ ${userId}`);
            }
        }
    }
});

client.login(process.env.BOT_TOKEN);
